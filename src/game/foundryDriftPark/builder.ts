import * as THREE from 'three';
import {
  FOUNDRY_CROSSOVER,
  FOUNDRY_FACILITY_HALF_X,
  FOUNDRY_FACILITY_HALF_Z,
  FOUNDRY_KERB_WIDTH,
  FOUNDRY_SKIDPAD,
  FOUNDRY_START_FINISH,
  type FoundryDriftParkLayout,
  type SampledPathPoint,
} from './layout';

export interface FoundryDriftParkBuildResult {
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

function makeAsphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Matte dark charcoal asphalt base
  ctx.fillStyle = '#2d3136';
  ctx.fillRect(0, 0, 512, 512);

  // Aggregate mineral speckle (no glossy plastic sheen)
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 34 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle rubber tire-line wear streaks
  const rubber = ctx.createLinearGradient(0, 0, 512, 0);
  rubber.addColorStop(0.0, 'rgba(18,20,23,0.18)');
  rubber.addColorStop(0.22, 'rgba(16,18,20,0.42)');
  rubber.addColorStop(0.5, 'rgba(28,31,36,0.08)');
  rubber.addColorStop(0.78, 'rgba(16,18,20,0.42)');
  rubber.addColorStop(1.0, 'rgba(18,20,23,0.18)');
  ctx.fillStyle = rubber;
  ctx.fillRect(0, 0, 512, 512);

  // Crisp solid white outer edge stripes
  ctx.fillStyle = 'rgba(232,235,238,0.92)';
  ctx.fillRect(14, 0, 12, 512);
  ctx.fillRect(486, 0, 12, 512);

  // Dashed white centerline
  ctx.fillStyle = 'rgba(226,230,234,0.82)';
  for (let y = 0; y < 512; y += 128) {
    ctx.fillRect(251, y + 18, 10, 64);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeConcreteApronTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Weathered industrial concrete base
  ctx.fillStyle = '#8b8e8c';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 122 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgba(${v},${v + 1},${v - 2},0.45)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Expansion joint grid
  ctx.strokeStyle = 'rgba(72,74,72,0.42)';
  ctx.lineWidth = 2;
  for (let k = 0; k <= 512; k += 128) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, k);
    ctx.lineTo(512, k);
    ctx.stroke();
  }

  // Subtle grime patches
  for (let i = 0; i < 18; i++) {
    const gx = Math.random() * 512;
    const gy = Math.random() * 512;
    const gr = 18 + Math.random() * 36;
    const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    g.addColorStop(0, 'rgba(74,72,66,0.18)');
    g.addColorStop(1, 'rgba(74,72,66,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSkidpadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2d3136';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate noise
  for (let i = 0; i < 10000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 36 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Concentric rubber drift marks matching TOP VIEW
  for (let r = 105; r <= 228; r += 6) {
    ctx.strokeStyle = `rgba(14,16,18,${0.12 + Math.sin((r - 105) * 0.08) * 0.14})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Crisp outer white border
  ctx.strokeStyle = 'rgba(235,238,242,0.88)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(256, 256, 246, 0, Math.PI * 2);
  ctx.stroke();

  // Inner dashed reference circle (radius ~12.5m / 38m -> ~84px)
  ctx.save();
  ctx.setLineDash([14, 12]);
  ctx.strokeStyle = 'rgba(235,238,242,0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 84, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Subtle inner hub dot
  ctx.strokeStyle = 'rgba(220,224,228,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(256, 256, 18, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeKerbTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c83a2b';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#e7e9ec';
  ctx.fillRect(0, 64, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCorrugatedSteelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6f7780';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, 0, 2, 256);
    ctx.fillStyle = 'rgba(25,28,32,0.22)';
    ctx.fillRect(x + 4, 0, 3, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckeredTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const size = 16;
  for (let y = 0; y < 64; y += size) {
    for (let x = 0; x < 256; x += size) {
      ctx.fillStyle = ((x / size + y / size) % 2 === 0) ? '#eceff2' : '#1b1f24';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRibbonGeometry(
  path: SampledPathPoint[],
  closed: boolean,
  yOffset: number,
  uvTileMeters = 20
): THREE.BufferGeometry {
  const count = path.length;
  const verts = closed ? count + 1 : count;
  const positions = new Float32Array(verts * 2 * 3);
  const normals = new Float32Array(verts * 2 * 3);
  const uvs = new Float32Array(verts * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i < verts; i++) {
    const pt = path[i % count];
    const hw = pt.halfWidth;
    const dy = Math.sin(pt.bankRad) * hw * 0.5;
    const vCoord =
      i === count
        ? (path[count - 1].arc +
            Math.hypot(path[0].x - path[count - 1].x, path[0].z - path[count - 1].z)) /
          uvTileMeters
        : pt.arc / uvTileMeters;

    const vi = i * 2;
    // Left vertex
    positions[vi * 3 + 0] = pt.x - pt.rx * hw;
    positions[vi * 3 + 1] = pt.y + yOffset - dy;
    positions[vi * 3 + 2] = pt.z - pt.rz * hw;
    normals[vi * 3 + 0] = 0;
    normals[vi * 3 + 1] = 1;
    normals[vi * 3 + 2] = 0;
    uvs[vi * 2 + 0] = 0;
    uvs[vi * 2 + 1] = vCoord;

    // Right vertex
    positions[(vi + 1) * 3 + 0] = pt.x + pt.rx * hw;
    positions[(vi + 1) * 3 + 1] = pt.y + yOffset + dy;
    positions[(vi + 1) * 3 + 2] = pt.z + pt.rz * hw;
    normals[(vi + 1) * 3 + 0] = 0;
    normals[(vi + 1) * 3 + 1] = 1;
    normals[(vi + 1) * 3 + 2] = 0;
    uvs[(vi + 1) * 2 + 0] = 1;
    uvs[(vi + 1) * 2 + 1] = vCoord;

    if (i < verts - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildKerbRibbon(
  path: SampledPathPoint[],
  closed: boolean,
  side: 1 | -1,
  minCurvature: number,
  yOffset: number
): THREE.BufferGeometry | null {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vBase = 0;
  const kw = FOUNDRY_KERB_WIDTH;

  const limit = closed ? path.length : path.length - 1;
  for (let i = 0; i < limit; i++) {
    const a = path[i];
    const b = path[(i + 1) % path.length];
    // Place kerb on inside apex of turn (side matches curvature sign)
    const apexMatch = side === 1 ? a.curvature > minCurvature : a.curvature < -minCurvature;
    if (!apexMatch) continue;

    const rInner = a.halfWidth - 0.1;
    const rOuter = a.halfWidth + kw;
    const rInnerB = b.halfWidth - 0.1;
    const rOuterB = b.halfWidth + kw;

    const ax1 = a.x + a.rx * side * rInner;
    const az1 = a.z + a.rz * side * rInner;
    const ax2 = a.x + a.rx * side * rOuter;
    const az2 = a.z + a.rz * side * rOuter;

    const bx1 = b.x + b.rx * side * rInnerB;
    const bz1 = b.z + b.rz * side * rInnerB;
    const bx2 = b.x + b.rx * side * rOuterB;
    const bz2 = b.z + b.rz * side * rOuterB;

    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    const v0 = a.arc / 3.2;
    const v1 = (a.arc + segLen) / 3.2;

    positions.push(
      ax1, a.y + yOffset, az1,
      ax2, a.y + yOffset + 0.06, az2,
      bx1, b.y + yOffset, bz1,
      bx2, b.y + yOffset + 0.06, bz2
    );
    uvs.push(0, v0, 1, v0, 0, v1, 1, v1);
    if (side === 1) {
      indices.push(vBase, vBase + 2, vBase + 1, vBase + 1, vBase + 2, vBase + 3);
    } else {
      indices.push(vBase, vBase + 1, vBase + 2, vBase + 1, vBase + 3, vBase + 2);
    }
    vBase += 4;
  }

  if (indices.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildFoundryDriftParkEnvironment(
  layout: FoundryDriftParkLayout
): FoundryDriftParkBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const keep = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Shared procedural textures & muted industrial PBR materials
  const asphaltTex = keep(makeAsphaltTexture());
  const concreteTex = keep(makeConcreteApronTexture());
  const skidTex = keep(makeSkidpadTexture());
  const kerbTex = keep(makeKerbTexture());
  const steelTex = keep(makeCorrugatedSteelTexture());
  const checkerTex = keep(makeCheckeredTexture());

  const asphaltMat = keep(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  const concreteMat = keep(
    new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.93,
      metalness: 0.02,
    })
  );
  const kerbMat = keep(
    new THREE.MeshStandardMaterial({
      map: kerbTex,
      roughness: 0.82,
      metalness: 0.02,
    })
  );
  const orangeBarrierMat = keep(
    new THREE.MeshStandardMaterial({
      color: 0xd46a24,
      roughness: 0.82,
      metalness: 0.05,
    })
  );
  const concreteBarrierMat = keep(
    new THREE.MeshStandardMaterial({
      color: 0xa2a5a6,
      roughness: 0.92,
      metalness: 0.03,
    })
  );
  const steelWallMat = keep(
    new THREE.MeshStandardMaterial({
      map: steelTex,
      color: 0x7c848c,
      roughness: 0.78,
      metalness: 0.32,
    })
  );
  const roofMat = keep(
    new THREE.MeshStandardMaterial({
      color: 0x4b5158,
      roughness: 0.75,
      metalness: 0.4,
    })
  );
  const orangeDoorMat = keep(
    new THREE.MeshStandardMaterial({
      color: 0xc95e22,
      roughness: 0.58,
      metalness: 0.25,
    })
  );
  const windowStripMat = keep(
    new THREE.MeshStandardMaterial({
      color: 0x3b4856,
      roughness: 0.25,
      metalness: 0.6,
    })
  );

  // 1. Flat Weathered Concrete Industrial Apron (480 x 340m) + distant muted ground plane
  const apronGeo = keep(new THREE.PlaneGeometry(480, 340));
  const apronMesh = new THREE.Mesh(apronGeo, concreteMat);
  apronMesh.rotation.x = -Math.PI / 2;
  apronMesh.position.y = -0.02;
  apronMesh.receiveShadow = true;
  group.add(apronMesh);

  const surroundGeo = keep(new THREE.PlaneGeometry(1400, 1400));
  const surroundMat = keep(
    new THREE.MeshStandardMaterial({ color: 0x5c645a, roughness: 0.98, metalness: 0.0 })
  );
  const surround = new THREE.Mesh(surroundGeo, surroundMat);
  surround.rotation.x = -Math.PI / 2;
  surround.position.y = -0.08;
  group.add(surround);

  // Yellow industrial hazard cross-hatched staging pads near container yards
  const hazardMat = keep(
    new THREE.MeshBasicMaterial({
      color: 0xc89b2b,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  const hazardBoxes: Array<[number, number, number, number]> = [
    [-156, 125, 38, 12],
    [-58, -126, 26, 12],
    [42, -126, 26, 12],
    [150, 125, 28, 11],
  ];
  for (const [hx, hz, hw, hd] of hazardBoxes) {
    const hGeo = keep(new THREE.PlaneGeometry(hw, hd));
    const hMesh = new THREE.Mesh(hGeo, hazardMat);
    hMesh.rotation.x = -Math.PI / 2;
    hMesh.position.set(hx, 0.005, hz);
    group.add(hMesh);
  }

  // 2. Continuous Asphalt Ribbons for ALL 4 Connected Sections (staggered y prevents z-fighting!)
  const outerGeo = keep(buildRibbonGeometry(layout.outerCircuit, true, 0.02, 18));
  const outerMesh = new THREE.Mesh(outerGeo, asphaltMat);
  outerMesh.receiveShadow = true;
  group.add(outerMesh);

  const connGeo = keep(buildRibbonGeometry(layout.northConnector, false, 0.03, 18));
  const connMesh = new THREE.Mesh(connGeo, asphaltMat);
  connMesh.receiveShadow = true;
  group.add(connMesh);

  const sBendGeo = keep(buildRibbonGeometry(layout.sBend, false, 0.038, 18));
  const sBendMesh = new THREE.Mesh(sBendGeo, asphaltMat);
  sBendMesh.receiveShadow = true;
  group.add(sBendMesh);

  const fig8Geo = keep(buildRibbonGeometry(layout.figureEight, true, 0.045, 18));
  const fig8Mesh = new THREE.Mesh(fig8Geo, asphaltMat);
  fig8Mesh.receiveShadow = true;
  group.add(fig8Mesh);

  // 3. Dedicated Circular Skidpad (diameter 76m)
  const skidGeo = keep(new THREE.CircleGeometry(FOUNDRY_SKIDPAD.outerRadius, 64));
  const skidMat = keep(
    new THREE.MeshStandardMaterial({
      map: skidTex,
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  const skidMesh = new THREE.Mesh(skidGeo, skidMat);
  skidMesh.rotation.x = -Math.PI / 2;
  skidMesh.position.set(FOUNDRY_SKIDPAD.cx, 0.034, FOUNDRY_SKIDPAD.cz);
  skidMesh.receiveShadow = true;
  group.add(skidMesh);

  // Crossover X junction plate inside Figure-Eight for crisp flat markings
  const xPlateGeo = keep(new THREE.PlaneGeometry(18, 18));
  const xPlateMat = keep(
    new THREE.MeshStandardMaterial({ color: 0x2d3136, roughness: 0.9, metalness: 0.04 })
  );
  const xPlate = new THREE.Mesh(xPlateGeo, xPlateMat);
  xPlate.rotation.x = -Math.PI / 2;
  xPlate.position.set(FOUNDRY_CROSSOVER.x, 0.052, FOUNDRY_CROSSOVER.z);
  xPlate.receiveShadow = true;
  group.add(xPlate);

  // Crisp Start / Finish checkered strip matching TOP VIEW
  const sfGeo = keep(new THREE.PlaneGeometry(4.4, 15.8));
  const sfMat = keep(new THREE.MeshBasicMaterial({ map: checkerTex, depthWrite: false }));
  const sfMesh = new THREE.Mesh(sfGeo, sfMat);
  sfMesh.rotation.x = -Math.PI / 2;
  sfMesh.position.set(FOUNDRY_START_FINISH.x, 0.058, FOUNDRY_START_FINISH.z);
  group.add(sfMesh);

  // Directional painted arrows on outer straights (clockwise travel)
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 3.2);
  arrowShape.lineTo(1.8, 0.2);
  arrowShape.lineTo(0.65, 0.2);
  arrowShape.lineTo(0.65, -2.8);
  arrowShape.lineTo(-0.65, -2.8);
  arrowShape.lineTo(-0.65, 0.2);
  arrowShape.lineTo(-1.8, 0.2);
  arrowShape.closePath();
  const arrowGeo = keep(new THREE.ShapeGeometry(arrowShape));
  const arrowMat = keep(
    new THREE.MeshBasicMaterial({
      color: 0xe2e6ea,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    })
  );
  const arrowCoords: Array<[number, number, number]> = [
    [-76, -100, -Math.PI / 2], // Top straight -> East
    [188, 2, Math.PI],         // East sweeper -> South
    [-78, 102, Math.PI / 2],   // Bottom straight -> West
    [-188, 2, 0],              // West sweeper -> North
  ];
  for (const [ax, az, rot] of arrowCoords) {
    const am = new THREE.Mesh(arrowGeo, arrowMat);
    am.rotation.x = -Math.PI / 2;
    am.rotation.z = rot;
    am.position.set(ax, 0.055, az);
    group.add(am);
  }

  // 4. Red-and-White Racing Kerbs along high-curvature apexes
  const kerbSpecs: Array<[SampledPathPoint[], boolean, 1 | -1, number, number]> = [
    [layout.outerCircuit, true, 1, 0.0085, 0.032],
    [layout.outerCircuit, true, -1, 0.0095, 0.032],
    [layout.figureEight, true, 1, 0.015, 0.052],
    [layout.figureEight, true, -1, 0.015, 0.052],
    [layout.sBend, false, 1, 0.014, 0.048],
    [layout.sBend, false, -1, 0.014, 0.048],
  ];
  for (const [path, closed, side, minCurv, yOff] of kerbSpecs) {
    const kGeo = buildKerbRibbon(path, closed, side, minCurv, yOff);
    if (kGeo) {
      keep(kGeo);
      const km = new THREE.Mesh(kGeo, kerbMat);
      km.receiveShadow = true;
      group.add(km);
    }
  }

  // Painted orange-amber clipping gate markers directly on the road surface (subtle, daylight-accurate)
  const clipMat = keep(
    new THREE.MeshBasicMaterial({
      color: 0xe6842a,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  const clipGeo = keep(new THREE.PlaneGeometry(3.8, 7.5));
  for (const cp of layout.clippingPoints) {
    const m = new THREE.Mesh(clipGeo, clipMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -cp.heading;
    m.position.set(cp.x, 0.06, cp.z);
    group.add(m);
  }

  // 5. Instanced Concrete & Safety-Orange Jersey Barriers directly from layout.barrierSegments
  const concreteSegs = layout.barrierSegments.filter((b) => !b.isOrange);
  const orangeSegs = layout.barrierSegments.filter((b) => b.isOrange);
  const barrierUnitGeo = keep(new THREE.BoxGeometry(0.68, 1.05, 1.0));
  const dummy = new THREE.Object3D();

  const populateBarriers = (segs: typeof concreteSegs, mat: THREE.MeshStandardMaterial) => {
    if (segs.length === 0) return;
    const inst = new THREE.InstancedMesh(barrierUnitGeo, mat, segs.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const dx = s.x2 - s.x1;
      const dz = s.z2 - s.z1;
      const len = Math.max(0.5, Math.hypot(dx, dz));
      dummy.position.set((s.x1 + s.x2) * 0.5, s.height * 0.5, (s.z1 + s.z2) * 0.5);
      dummy.rotation.set(0, Math.atan2(dx, dz), 0);
      dummy.scale.set(1, 1, len + 0.16);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  };
  populateBarriers(concreteSegs, concreteBarrierMat);
  populateBarriers(orangeSegs, orangeBarrierMat);

  // 6. Industrial Corrugated Warehouses & Pit Garages (with orange workshop doors & clerestory windows)
  for (const b of layout.buildings) {
    const bg = new THREE.Group();
    bg.position.set(b.x, 0, b.z);
    bg.rotation.y = b.rotY;

    const bodyGeo = keep(new THREE.BoxGeometry(b.w, b.h, b.d));
    const body = new THREE.Mesh(bodyGeo, steelWallMat);
    body.position.y = b.h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    bg.add(body);

    // Gabled roof overhang
    const roofGeo = keep(new THREE.BoxGeometry(b.w + 1.8, 0.9, b.d + 1.8));
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = b.h + 0.4;
    roof.castShadow = true;
    bg.add(roof);

    // Upper clerestory industrial window strip
    const winGeo = keep(new THREE.BoxGeometry(b.w * 0.78, 1.5, b.d + 0.16));
    const win = new THREE.Mesh(winGeo, windowStripMat);
    win.position.y = b.h * 0.72;
    bg.add(win);

    if (b.hasOrangeDoor) {
      const doorCount = b.kind === 'pit_garage' ? 3 : 2;
      const doorGeo = keep(new THREE.BoxGeometry(7.0, 5.2, 0.25));
      for (let d = 0; d < doorCount; d++) {
        const door = new THREE.Mesh(doorGeo, orangeDoorMat);
        const offset = (d - (doorCount - 1) * 0.5) * (b.w / (doorCount + 0.6));
        door.position.set(offset, 2.6, b.d * 0.5 + 0.08);
        bg.add(door);
      }
    }
    group.add(bg);
  }

  // 7. Instanced Modular Shipping Containers (orange & slate steel)
  const contGeo = keep(new THREE.BoxGeometry(3.0, 2.7, 11.4));
  const contMat = keep(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.25 })
  );
  const contInst = new THREE.InstancedMesh(contGeo, contMat, layout.containers.length);
  contInst.castShadow = true;
  contInst.receiveShadow = true;
  const col = new THREE.Color();
  for (let i = 0; i < layout.containers.length; i++) {
    const c = layout.containers[i];
    dummy.position.set(c.x, c.y, c.z);
    dummy.rotation.set(0, c.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    contInst.setMatrixAt(i, dummy.matrix);
    col.setHex(c.colorHex);
    contInst.setColorAt(i, col);
  }
  contInst.instanceMatrix.needsUpdate = true;
  if (contInst.instanceColor) contInst.instanceColor.needsUpdate = true;
  group.add(contInst);

  // 8. Instanced Industrial Floodlight Masts
  const poleGeo = keep(new THREE.CylinderGeometry(0.24, 0.42, 18.0, 8));
  const headGeo = keep(new THREE.BoxGeometry(3.2, 0.9, 1.1));
  const poleMat = keep(
    new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.62, metalness: 0.55 })
  );
  const headMat = keep(
    new THREE.MeshStandardMaterial({ color: 0xc8d0d8, roughness: 0.35, metalness: 0.4 })
  );
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, layout.floodlights.length);
  const headInst = new THREE.InstancedMesh(headGeo, headMat, layout.floodlights.length);
  for (let i = 0; i < layout.floodlights.length; i++) {
    const fl = layout.floodlights[i];
    dummy.position.set(fl.x, 9.0, fl.z);
    dummy.rotation.set(0, fl.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(fl.x, 18.1, fl.z);
    dummy.updateMatrix();
    headInst.setMatrixAt(i, dummy.matrix);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  headInst.instanceMatrix.needsUpdate = true;
  group.add(poleInst, headInst);

  // 9. Instanced Tire Stacks tucked behind apex outer barriers
  const tireGeo = keep(new THREE.CylinderGeometry(0.55, 0.55, 0.36, 10));
  const tireMat = keep(
    new THREE.MeshStandardMaterial({ color: 0x202326, roughness: 0.92, metalness: 0.05 })
  );
  const totalTires = layout.tireStacks.reduce((acc, t) => acc + t.layers, 0);
  if (totalTires > 0) {
    const tireInst = new THREE.InstancedMesh(tireGeo, tireMat, totalTires);
    let ti = 0;
    for (const ts of layout.tireStacks) {
      for (let l = 0; l < ts.layers; l++) {
        dummy.position.set(ts.x, 0.18 + l * 0.37, ts.z);
        dummy.rotation.set(0, l * 0.4, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tireInst.setMatrixAt(ti++, dummy.matrix);
      }
    }
    tireInst.instanceMatrix.needsUpdate = true;
    group.add(tireInst);
  }

  // 10. Perimeter Chain-Link Safety Fence (translucent, clean silhouette)
  const fenceMat = keep(
    new THREE.MeshStandardMaterial({
      color: 0x626b73,
      roughness: 0.65,
      metalness: 0.55,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    })
  );
  const fx = FOUNDRY_FACILITY_HALF_X;
  const fz = FOUNDRY_FACILITY_HALF_Z;
  const fH = 3.2;
  const fenceSides: Array<[number, number, number, number]> = [
    [0, -fz, fx * 2, 0],
    [0, fz, fx * 2, 0],
    [-fx, 0, fz * 2, Math.PI / 2],
    [fx, 0, fz * 2, Math.PI / 2],
  ];
  for (const [px, pz, len, ry] of fenceSides) {
    const fGeo = keep(new THREE.PlaneGeometry(len, fH));
    const fm = new THREE.Mesh(fGeo, fenceMat);
    fm.position.set(px, fH * 0.5, pz);
    fm.rotation.y = ry;
    group.add(fm);
  }

  // 11. Distant Low Industrial Treeline Ring (no city skyscrapers!)
  const treeGeo = keep(new THREE.DodecahedronGeometry(9.0, 0));
  const treeMat = keep(
    new THREE.MeshStandardMaterial({ color: 0x4b5646, roughness: 0.96, metalness: 0.0 })
  );
  const treeCount = 46;
  const treeInst = new THREE.InstancedMesh(treeGeo, treeMat, treeCount);
  for (let i = 0; i < treeCount; i++) {
    const ang = (i / treeCount) * Math.PI * 2;
    const rx = 285 + (i % 4) * 24;
    const rz = 210 + (i % 3) * 22;
    const sc = 0.75 + (i % 5) * 0.25;
    dummy.position.set(Math.cos(ang) * rx, sc * 5.0, Math.sin(ang) * rz);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.set(sc * 1.4, sc * 0.9, sc);
    dummy.updateMatrix();
    treeInst.setMatrixAt(i, dummy.matrix);
  }
  treeInst.instanceMatrix.needsUpdate = true;
  group.add(treeInst);

  return { group, disposables };
}
