import * as THREE from 'three';
import type { ProceduralTextures } from '../textures';
import {
  FOUNDRY_LANE_CENTERS_X,
  FOUNDRY_LANE_CENTER_Z,
  FOUNDRY_LANE_RADIUS_X,
  FOUNDRY_LANE_RADIUS_Z,
  FOUNDRY_PROPS,
  FOUNDRY_SURFACES,
  FOUNDRY_TRUCK_COUNT,
  getFoundryColumnPlacements,
  type FoundryProp,
  type FoundryRing,
  type FoundrySurface,
} from './arena';

export interface FoundryArenaVisuals {
  group: THREE.Group;
  trucks: THREE.Group[];
  propRefs: Array<{ prop: FoundryProp; group: THREE.Group; tipProgress: number }>;
  ringRefs: Array<{ ring: FoundryRing; group: THREE.Group }>;
  emissiveMats: Array<{ mat: THREE.MeshStandardMaterial; day: number; night: number }>;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Reusable lofted procedural car body shell extracted from Skyline Foundry's CarView.tsx.
 * Provided as a standalone builder without touching Velocity Drift Pro's Garage car models.
 */
export function buildFoundryCarShellGeometry(
  width: number,
  length: number,
  height: number
): THREE.BufferGeometry {
  const sections: Array<[number, number, number]> = [
    [-0.5, 0.72, 0.34],
    [-0.39, 0.96, 0.68],
    [-0.19, 1.0, 0.81],
    [0.08, 0.94, 0.75],
    [0.32, 0.99, 0.59],
    [0.5, 0.72, 0.36],
  ];
  const profile: Array<[number, number]> = [
    [-0.83, 0.12],
    [-1.0, 0.28],
    [-0.9, 0.68],
    [-0.48, 1.0],
    [0.48, 1.0],
    [0.9, 0.68],
    [1.0, 0.28],
    [0.83, 0.12],
  ];

  const vertices: number[] = [];
  const indices: number[] = [];
  for (const [zNorm, wideScale, topScale] of sections) {
    for (const [px, py] of profile) {
      vertices.push(px * (width / 2) * wideScale, py * height * topScale + 0.18, zNorm * length);
    }
  }
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < 8; j++) {
      const a = i * 8 + j;
      const b = i * 8 + ((j + 1) % 8);
      indices.push(a, b, a + 8, b, b + 8, a + 8);
    }
  }
  for (let j = 1; j < 7; j++) {
    indices.push(0, j + 1, j, 40, 40 + j, 41 + j);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Builds a single sloped or flat Foundry deck with outward-wound solid faces,
 * exact plane-aligned lane dashes (zero Euler sign mistakes), perimeter trim,
 * and underside structural steel slab/wedge.
 */
export function buildFoundryDeckGroup(
  surface: FoundrySurface,
  sharedMats: {
    roadMat: THREE.MeshStandardMaterial;
    rampMat: THREE.MeshStandardMaterial;
    skyMat: THREE.MeshStandardMaterial;
    bonusMat: THREE.MeshStandardMaterial;
    catchMat: THREE.MeshStandardMaterial;
    bankMat: THREE.MeshStandardMaterial;
    steelMat: THREE.MeshStandardMaterial;
    amberEdgeMat: THREE.MeshStandardMaterial;
    cyanEdgeMat: THREE.MeshStandardMaterial;
    dashMat: THREE.MeshBasicMaterial;
    bonusDashMat: THREE.MeshBasicMaterial;
    dashGeo: THREE.PlaneGeometry;
  },
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const isRunout = surface.id === 'drop-runout';
  // Slight offset on drop-runout prevents Z-fighting with the yard asphalt plane at y=0
  g.position.set(surface.x, surface.y + (isRunout ? 0.045 : 0), surface.z);

  const hw = surface.w / 2;
  const hd = surface.d / 2;
  const corners: Array<[number, number]> = [
    [-hw, -hd],
    [-hw, hd],
    [hw, hd],
    [hw, -hd],
  ];

  const pos: number[] = [];
  const uvs: number[] = [];
  for (const [cx, cz] of corners) {
    pos.push(cx, surface.sx * cx + surface.sz * cz, cz);
    uvs.push((cx + hw) / 14, (cz + hd) / 14);
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  deckGeo.setIndex([0, 1, 2, 0, 2, 3]);
  deckGeo.computeVertexNormals();
  disposables.push(deckGeo);

  const mat =
    surface.kind === 'bonus'
      ? sharedMats.bonusMat
      : surface.kind === 'catch'
        ? sharedMats.catchMat
        : surface.kind === 'ramp'
          ? sharedMats.rampMat
          : surface.kind === 'bank'
            ? sharedMats.bankMat
            : surface.sector === 'sky'
              ? sharedMats.skyMat
              : sharedMats.roadMat;

  const mesh = new THREE.Mesh(deckGeo, mat);
  mesh.receiveShadow = true;
  if (surface.y > 1) mesh.castShadow = true;
  g.add(mesh);

  // Subtle glowing perimeter guide trim (flush along top edges)
  const edgePts = [...corners, corners[0]].map(
    ([cx, cz]) => new THREE.Vector3(cx, surface.sx * cx + surface.sz * cz + 0.06, cz)
  );
  // Use straight edge segments; a spline rounds/overshoots the rectangular driving surface.
  const edgeCurve = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 0; i < edgePts.length - 1; i++) {
    edgeCurve.add(new THREE.LineCurve3(edgePts[i], edgePts[i + 1]));
  }
  const edgeGeo = new THREE.TubeGeometry(edgeCurve, 24, 0.13, 6, false);
  const edgeMesh = new THREE.Mesh(
    edgeGeo,
    surface.kind === 'catch' ? sharedMats.cyanEdgeMat : sharedMats.amberEdgeMat
  );
  g.add(edgeMesh);
  disposables.push(edgeGeo);

  // Solid underside steel slab for flat elevated decks
  if (!surface.sx && !surface.sz && surface.y > 0) {
    const slabGeo = new THREE.BoxGeometry(surface.w, 0.72, surface.d);
    const slab = new THREE.Mesh(slabGeo, sharedMats.steelMat);
    slab.position.set(0, -0.39, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);
    disposables.push(slabGeo);
  }

  // Solid outward-wound steel side skirts + bottom cap for sloped ramps & banks
  if ((surface.sx !== 0 || surface.sz !== 0) && surface.kind !== 'catch') {
    const isSolidGroundWedge =
      surface.id === 'mid-access' ||
      surface.id === 'drop-chute' ||
      surface.kind === 'bank';
    const isMidTierWedge = surface.id === 'sky-access';
    const thickness = surface.kind === 'bank' ? 2.2 : 0.72;

    const tv: number[] = [];
    const ti: number[] = [];
    // Top 4 corners (0..3)
    for (const [cx, cz] of corners) {
      tv.push(cx, surface.sx * cx + surface.sz * cz - 0.01, cz);
    }
    // Bottom 4 corners (4..7)
    for (const [cx, cz] of corners) {
      const topY = surface.sx * cx + surface.sz * cz;
      const botY = isSolidGroundWedge
        ? Math.min(topY - 0.08, -surface.y)
        : isMidTierWedge
          ? Math.min(topY - 0.08, 20 - surface.y)
          : topY - thickness;
      tv.push(cx, botY, cz);
    }
    // Outward-facing side faces: (i, i+4, next, next, i+4, next+4)
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      ti.push(i, i + 4, next, next, i + 4, next + 4);
    }
    // Bottom cap facing downward (-Y)
    ti.push(4, 6, 5, 4, 7, 6);

    const skirtGeo = new THREE.BufferGeometry();
    skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(tv, 3));
    skirtGeo.setIndex(ti);
    skirtGeo.computeVertexNormals();
    const skirt = new THREE.Mesh(skirtGeo, sharedMats.steelMat);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    g.add(skirt);
    disposables.push(skirtGeo);
  }

  // Mathematically exact plane-aligned center lane dashes using orthonormal basis
  // Guaranteed flush on EVERY inclined surface (positive or negative sx, sz)!
  const surfaceNormal = new THREE.Vector3(-surface.sx, 1, -surface.sz).normalize();
  const travelAlongX =
    Math.abs(surface.sx) > Math.abs(surface.sz) ||
    (surface.sx === 0 && surface.sz === 0 && surface.w > surface.d);

  const rawDir = travelAlongX
    ? new THREE.Vector3(1, surface.sx, 0).normalize()
    : new THREE.Vector3(0, surface.sz, 1).normalize();
  const rightAxis = new THREE.Vector3().crossVectors(rawDir, surfaceNormal).normalize();
  const basisMat = new THREE.Matrix4().makeBasis(rightAxis, rawDir, surfaceNormal);
  const dashQuat = new THREE.Quaternion().setFromRotationMatrix(basisMat);

  // Skip dashes on narrow catch side walls
  if (surface.d > 3 && surface.kind !== 'bank') {
    const span = travelAlongX ? surface.w : surface.d;
    const step = 6.0;
    const count = Math.max(1, Math.floor(span / step));
    const dashMaterial =
      surface.kind === 'bonus' ? sharedMats.bonusDashMat : sharedMats.dashMat;

    for (let i = 0; i < count; i++) {
      const offset = -span / 2 + (span / count) * (i + 0.5);
      const xPos = travelAlongX ? offset : 0;
      const zPos = travelAlongX ? 0 : offset;
      const yPos = surface.sx * xPos + surface.sz * zPos;
      const dash = new THREE.Mesh(sharedMats.dashGeo, dashMaterial);
      dash.position.set(xPos, yPos, zPos).addScaledVector(surfaceNormal, 0.045);
      dash.quaternion.copy(dashQuat);
      g.add(dash);
    }
  }

  return g;
}

/**
 * Reusable Skyline Foundry gantry boost ring with emissive core, inner halo,
 * steel outer frame, and 8 radial clamp blocks.
 */
export function buildFoundryRingGroup(
  ring: FoundryRing,
  disposables: Array<{ dispose: () => void }>,
  emissiveMats: Array<{ mat: THREE.MeshStandardMaterial; day: number; night: number }>
): THREE.Group {
  const isGold = Boolean(ring.isGold);
  const g = new THREE.Group();
  g.position.set(ring.x, ring.y, ring.z);
  g.rotation.y = Math.PI / 2;

  const coreGeo = new THREE.TorusGeometry(ring.r, 0.32, 12, 48);
  const haloGeo = new THREE.TorusGeometry(ring.r + 0.54, 0.14, 8, 40);
  const frameGeo = new THREE.TorusGeometry(ring.r + 0.72, 0.2, 8, 32);
  const clampGeo = new THREE.BoxGeometry(0.72, 0.72, 0.58);

  const coreMat = new THREE.MeshStandardMaterial({
    color: isGold ? 0xfbbf24 : 0x60edff,
    emissive: isGold ? 0xf59e0b : 0x20bded,
    emissiveIntensity: 2.1,
    metalness: 0.58,
    roughness: 0.16,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: isGold ? 0xfef08a : 0xc2fbff,
    transparent: true,
    opacity: 0.78,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x30414d,
    metalness: 0.82,
    roughness: 0.38,
  });

  g.add(new THREE.Mesh(coreGeo, coreMat));
  g.add(new THREE.Mesh(haloGeo, haloMat));
  g.add(new THREE.Mesh(frameGeo, frameMat));

  const clamps = new THREE.InstancedMesh(clampGeo, frameMat, 8);
  const d = new THREE.Object3D();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    d.position.set(Math.cos(a) * ring.r, Math.sin(a) * ring.r, 0);
    d.rotation.set(0, 0, a);
    d.updateMatrix();
    clamps.setMatrixAt(i, d.matrix);
  }
  clamps.instanceMatrix.needsUpdate = true;
  g.add(clamps);

  emissiveMats.push({ mat: coreMat, day: 2.1, night: 3.1 });
  disposables.push(coreGeo, haloGeo, frameGeo, clampGeo, coreMat, haloMat, frameMat);
  return g;
}

/**
 * Composite multi-part box truck for Skyline Foundry's 5 elliptical traffic loops.
 */
export function buildFoundryTruckGroup(
  index: number,
  mats: {
    trailerGeo: THREE.BoxGeometry;
    cabGeo: THREE.BoxGeometry;
    windshieldGeo: THREE.BoxGeometry;
    chassisGeo: THREE.BoxGeometry;
    wheelGeo: THREE.CylinderGeometry;
    lightGeo: THREE.BoxGeometry;
    darkMat: THREE.MeshStandardMaterial;
    tireMat: THREE.MeshStandardMaterial;
    headlightMat: THREE.MeshBasicMaterial;
    taillightMat: THREE.MeshBasicMaterial;
    trailerMats: THREE.MeshStandardMaterial[];
    cabMats: THREE.MeshStandardMaterial[];
  }
): THREE.Group {
  const g = new THREE.Group();
  const alt = index % 2;

  const trailer = new THREE.Mesh(mats.trailerGeo, mats.trailerMats[alt]);
  trailer.position.set(0, 1.9, -0.8);
  trailer.castShadow = true;
  trailer.receiveShadow = true;

  const cab = new THREE.Mesh(mats.cabGeo, mats.cabMats[alt]);
  cab.position.set(0, 1.25, 2.2);
  cab.castShadow = true;
  cab.receiveShadow = true;

  const windshield = new THREE.Mesh(mats.windshieldGeo, mats.darkMat);
  windshield.position.set(0, 1.8, 3.07);

  const chassis = new THREE.Mesh(mats.chassisGeo, mats.darkMat);
  chassis.position.set(0, 0.35, 0);

  g.add(trailer, cab, windshield, chassis);

  for (const wx of [-1.17, 1.17]) {
    for (const wz of [-2.0, 2.0]) {
      const wheel = new THREE.Mesh(mats.wheelGeo, mats.tireMat);
      wheel.position.set(wx, 0.5, wz);
      wheel.rotation.z = Math.PI / 2;
      g.add(wheel);
    }
  }

  for (const lx of [-0.9, 0.9]) {
    const hl = new THREE.Mesh(mats.lightGeo, mats.headlightMat);
    hl.position.set(lx, 0.9, 3.1);
    const tl = new THREE.Mesh(mats.lightGeo, mats.taillightMat);
    tl.position.set(lx, 0.95, -3.02);
    g.add(hl, tl);
  }

  return g;
}

/**
 * Breakable mid-tier stunt prop: cone (0), foam barrier (1), or hazard sign (2).
 */
export function buildFoundryPropGroup(
  prop: FoundryProp,
  mats: {
    coneGeo: THREE.ConeGeometry;
    baseGeo: THREE.BoxGeometry;
    barrierGeo: THREE.BoxGeometry;
    postGeo: THREE.BoxGeometry;
    signGeo: THREE.BoxGeometry;
    coneMat: THREE.MeshStandardMaterial;
    barrierMat: THREE.MeshStandardMaterial;
    signMat: THREE.MeshStandardMaterial;
    darkMat: THREE.MeshStandardMaterial;
    steelMat: THREE.MeshStandardMaterial;
  }
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(prop.x, prop.y, prop.z);

  if (prop.kind === 0) {
    const cone = new THREE.Mesh(mats.coneGeo, mats.coneMat);
    cone.position.y = 0.5;
    cone.castShadow = true;
    const base = new THREE.Mesh(mats.baseGeo, mats.darkMat);
    base.position.y = 0.05;
    g.add(cone, base);
  } else if (prop.kind === 1) {
    const barrier = new THREE.Mesh(mats.barrierGeo, mats.barrierMat);
    barrier.position.y = 0.4;
    barrier.castShadow = true;
    g.add(barrier);
  } else {
    const post = new THREE.Mesh(mats.postGeo, mats.steelMat);
    post.position.y = 0.65;
    const sign = new THREE.Mesh(mats.signGeo, mats.signMat);
    sign.position.y = 1.2;
    sign.castShadow = true;
    g.add(post, sign);
  }

  return g;
}

/**
 * Assembles the complete 3-tier Skyline Foundry playable structure:
 * elevated decks, ramps, support columns, 5 elliptical traffic lanes with 10 trucks,
 * and 15 breakable mid-tier props.
 */
export function buildSkylineFoundryStructure(
  textures: ProceduralTextures
): FoundryArenaVisuals {
  const group = new THREE.Group();
  const trucks: THREE.Group[] = [];
  const propRefs: Array<{ prop: FoundryProp; group: THREE.Group; tipProgress: number }> = [];
  const ringRefs: Array<{ ring: FoundryRing; group: THREE.Group }> = [];
  const emissiveMats: Array<{ mat: THREE.MeshStandardMaterial; day: number; night: number }> = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const concreteTex = textures.concreteMap.clone();
  concreteTex.repeat.set(1.5, 1.5);
  concreteTex.needsUpdate = true;
  const grateTex = textures.steelGrateMap.clone();
  grateTex.repeat.set(2, 2);
  grateTex.needsUpdate = true;

  const sharedMats = {
    roadMat: new THREE.MeshStandardMaterial({
      color: 0x3b5360,
      map: concreteTex,
      roughness: 0.82,
      metalness: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    rampMat: new THREE.MeshStandardMaterial({
      color: 0x6c808e,
      map: grateTex,
      roughness: 0.56,
      metalness: 0.44,
    }),
    skyMat: new THREE.MeshStandardMaterial({
      color: 0x4b6170,
      map: concreteTex,
      roughness: 0.72,
      metalness: 0.28,
    }),
    bonusMat: new THREE.MeshStandardMaterial({
      color: 0xb7883a,
      roughness: 0.46,
      metalness: 0.52,
    }),
    catchMat: new THREE.MeshStandardMaterial({
      color: 0x267484,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.42,
    }),
    bankMat: new THREE.MeshStandardMaterial({
      color: 0x52616e,
      map: concreteTex,
      roughness: 0.78,
      metalness: 0.16,
    }),
    steelMat: new THREE.MeshStandardMaterial({
      color: 0x354756,
      roughness: 0.46,
      metalness: 0.78,
    }),
    amberEdgeMat: new THREE.MeshStandardMaterial({
      color: 0xffc34d,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    }),
    cyanEdgeMat: new THREE.MeshStandardMaterial({
      color: 0x5fe5ff,
      emissive: 0x0891b2,
      emissiveIntensity: 1.55,
      roughness: 0.18,
    }),
    dashMat: new THREE.MeshBasicMaterial({
      color: 0xc5d5dc,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    bonusDashMat: new THREE.MeshBasicMaterial({
      color: 0xfff1a6,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    dashGeo: new THREE.PlaneGeometry(0.32, 2.2),
  };
  emissiveMats.push(
    { mat: sharedMats.catchMat, day: 0.45, night: 1.35 },
    { mat: sharedMats.amberEdgeMat, day: 0.9, night: 2.1 },
    { mat: sharedMats.cyanEdgeMat, day: 1.55, night: 2.8 }
  );
  disposables.push(concreteTex, grateTex, ...Object.values(sharedMats));

  // Build all elevated surfaces (skip base ground plane — track.ts renders the full PBR wet asphalt deck)
  for (const s of FOUNDRY_SURFACES) {
    if (s.kind === 'ground') continue;
    const deck = buildFoundryDeckGroup(s, sharedMats, disposables);
    group.add(deck);
  }

  // High-contrast route arrows on the actual connected climbs and launch approaches.
  // One shared geometry/material keeps the additional cost low on mobile.
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(-0.34, -1.6);
  arrowShape.lineTo(0.34, -1.6);
  arrowShape.lineTo(0.34, 0.25);
  arrowShape.lineTo(1.0, 0.25);
  arrowShape.lineTo(0, 1.65);
  arrowShape.lineTo(-1.0, 0.25);
  arrowShape.lineTo(-0.34, 0.25);
  arrowShape.closePath();
  const arrowGeo = new THREE.ShapeGeometry(arrowShape);
  const arrowMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a, polygonOffset: true, polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const routeArrows: Array<{ id: string; alongX: boolean; count: number }> = [
    { id: 'mid-access', alongX: false, count: 5 },
    { id: 'sky-access', alongX: false, count: 3 },
    { id: 'runway', alongX: true, count: 4 },
    { id: 'drop-chute', alongX: true, count: 3 },
  ];
  for (const route of routeArrows) {
    const surface = FOUNDRY_SURFACES.find((s) => s.id === route.id);
    if (!surface) continue;
    const normal = new THREE.Vector3(-surface.sx, 1, -surface.sz).normalize();
    const forward = route.alongX
      ? new THREE.Vector3(1, surface.sx, 0).normalize()
      : new THREE.Vector3(0, surface.sz, 1).normalize();
    const lateral = new THREE.Vector3().crossVectors(forward, normal).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(lateral, forward, normal)
    );
    const span = route.alongX ? surface.w : surface.d;
    for (let i = 0; i < route.count; i++) {
      const offset = (i + 0.5) / route.count * span - span / 2;
      const dx = route.alongX ? offset : 0;
      const dz = route.alongX ? 0 : offset;
      const arrow = new THREE.Mesh(arrowGeo, arrowMat);
      arrow.position.set(surface.x + dx, surface.y + surface.sx * dx + surface.sz * dz, surface.z + dz);
      arrow.position.addScaledVector(normal, 0.075);
      arrow.quaternion.copy(q);
      group.add(arrow);
    }
  }
  disposables.push(arrowGeo, arrowMat);

  // Instanced structural steel support columns (exact same coordinates as physics obstacles!)
  const columnPlacements = getFoundryColumnPlacements();
  if (columnPlacements.length > 0) {
    const colGeo = new THREE.BoxGeometry(0.76, 1, 0.76);
    const colInst = new THREE.InstancedMesh(colGeo, sharedMats.steelMat, columnPlacements.length);
    colInst.castShadow = true;
    colInst.receiveShadow = true;
    const d = new THREE.Object3D();
    columnPlacements.forEach((c, idx) => {
      d.position.set(c.x, c.baseY + c.h / 2, c.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, c.h, 1);
      d.updateMatrix();
      colInst.setMatrixAt(idx, d.matrix);
    });
    colInst.instanceMatrix.needsUpdate = true;
    group.add(colInst);
    disposables.push(colGeo);

    // Grounded contact shadows beneath every support column (at its supporting deck height)
    const shadowGeo = new THREE.PlaneGeometry(3.4, 3.4);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const shadowInst = new THREE.InstancedMesh(shadowGeo, shadowMat, columnPlacements.length);
    columnPlacements.forEach((c, idx) => {
      d.position.set(c.x, c.baseY + 0.03, c.z);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      shadowInst.setMatrixAt(idx, d.matrix);
    });
    shadowInst.instanceMatrix.needsUpdate = true;
    group.add(shadowInst);
    disposables.push(shadowGeo, shadowMat);
  }

  // 5 elliptical traffic lane guide lines matching sampleFoundryTruck exactly
  const laneLineMat = new THREE.LineBasicMaterial({
    color: 0x90a5a7,
    transparent: true,
    opacity: 0.55,
  });
  disposables.push(laneLineMat);
  for (const cx of FOUNDRY_LANE_CENTERS_X) {
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j < 84; j++) {
      const a = (j / 84) * Math.PI * 2;
      pts.push(
        new THREE.Vector3(
          cx + FOUNDRY_LANE_RADIUS_X * Math.cos(a),
          0.06,
          FOUNDRY_LANE_CENTER_Z + FOUNDRY_LANE_RADIUS_Z * Math.sin(a)
        )
      );
    }
    const laneGeo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.LineLoop(laneGeo, laneLineMat));
    disposables.push(laneGeo);
  }

  // 10 multi-part looping yard trucks sharing geometries & materials
  const truckMats = {
    trailerGeo: new THREE.BoxGeometry(2.55, 2.65, 4.4),
    cabGeo: new THREE.BoxGeometry(2.35, 2.25, 1.7),
    windshieldGeo: new THREE.BoxGeometry(1.95, 0.68, 0.06),
    chassisGeo: new THREE.BoxGeometry(2.2, 0.42, 6.5),
    wheelGeo: new THREE.CylinderGeometry(0.49, 0.49, 0.35, 12),
    lightGeo: new THREE.BoxGeometry(0.35, 0.22, 0.06),
    darkMat: new THREE.MeshStandardMaterial({ color: 0x172831, roughness: 0.4, metalness: 0.55 }),
    tireMat: new THREE.MeshStandardMaterial({ color: 0x12191c, roughness: 0.92 }),
    headlightMat: new THREE.MeshBasicMaterial({ color: 0xfff0b0 }),
    taillightMat: new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
    trailerMats: [
      new THREE.MeshStandardMaterial({ color: 0x9caeb5, roughness: 0.55, metalness: 0.32 }),
      new THREE.MeshStandardMaterial({ color: 0xc4b7a0, roughness: 0.58, metalness: 0.28 }),
    ],
    cabMats: [
      new THREE.MeshStandardMaterial({ color: 0x427d84, roughness: 0.42, metalness: 0.46 }),
      new THREE.MeshStandardMaterial({ color: 0xb66c38, roughness: 0.42, metalness: 0.46 }),
    ],
  };
  disposables.push(
    truckMats.trailerGeo,
    truckMats.cabGeo,
    truckMats.windshieldGeo,
    truckMats.chassisGeo,
    truckMats.wheelGeo,
    truckMats.lightGeo,
    truckMats.darkMat,
    truckMats.tireMat,
    truckMats.headlightMat,
    truckMats.taillightMat,
    ...truckMats.trailerMats,
    ...truckMats.cabMats
  );

  for (let i = 0; i < FOUNDRY_TRUCK_COUNT; i++) {
    const truck = buildFoundryTruckGroup(i, truckMats);
    trucks.push(truck);
    group.add(truck);
  }

  // 15 breakable mid-tier stunt props sharing geometries & materials
  const propMats = {
    coneGeo: new THREE.ConeGeometry(0.35, 1.0, 10),
    baseGeo: new THREE.BoxGeometry(0.8, 0.1, 0.8),
    barrierGeo: new THREE.BoxGeometry(1.8, 0.8, 0.55),
    postGeo: new THREE.BoxGeometry(0.1, 1.3, 0.1),
    signGeo: new THREE.BoxGeometry(1.15, 0.65, 0.12),
    coneMat: new THREE.MeshStandardMaterial({ color: 0xfb8b35, roughness: 0.52, metalness: 0.08 }),
    barrierMat: new THREE.MeshStandardMaterial({ color: 0xf1ac3c, roughness: 0.58, metalness: 0.1 }),
    signMat: new THREE.MeshStandardMaterial({ color: 0xf5d05d, roughness: 0.42, metalness: 0.25 }),
    darkMat: truckMats.darkMat,
    steelMat: sharedMats.steelMat,
  };
  disposables.push(
    propMats.coneGeo,
    propMats.baseGeo,
    propMats.barrierGeo,
    propMats.postGeo,
    propMats.signGeo,
    propMats.coneMat,
    propMats.barrierMat,
    propMats.signMat
  );

  for (const prop of FOUNDRY_PROPS) {
    const pg = buildFoundryPropGroup(prop, propMats);
    propRefs.push({ prop, group: pg, tipProgress: 0 });
    group.add(pg);
  }

  return { group, trucks, propRefs, ringRefs, emissiveMats, disposables };
}
