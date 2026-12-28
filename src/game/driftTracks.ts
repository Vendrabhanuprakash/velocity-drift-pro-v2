import * as THREE from 'three';
import type { LevelTheme } from '../types/racing';
import type { TrackSample } from './track';
import {
  describeHorizonChunk,
  HORIZON_CHUNK_LENGTH_M,
  HORIZON_VISIBLE_CHUNKS,
  type HorizonRegionSpec,
} from './horizonHighway';

export interface DriftClippingPoint {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface DriftTrackOverlayResult {
  clippingPoints: DriftClippingPoint[];
  disposables: Array<{ dispose: () => void }>;
  nightEmissiveMats: Array<{ mat: THREE.MeshStandardMaterial; day: number; night: number }>;
}

/**
 * Builds distinct, lightweight instanced scenery & clipping-point gates for the
 * 4 dedicated Professional Drift Tracks (Levels 5-8).
 */
export function buildDriftTrackEnvironment(
  theme: LevelTheme,
  samples: TrackSample[],
  roadHalfWidth: number,
  guardrailOffset: number,
  group: THREE.Group
): DriftTrackOverlayResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const nightEmissiveMats: Array<{ mat: THREE.MeshStandardMaterial; day: number; night: number }> = [];
  const clippingPoints: DriftClippingPoint[] = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };
  const dummy = new THREE.Object3D();
  const N = samples.length;

  // 1. Place clipping-point gates at high-curvature drift apexes (used by ProfessionalDriftScorer)
  const gateAccent =
    theme === 'neon_docks'
      ? 0x22d3ee
      : theme === 'drift_foundry'
        ? 0xf59e0b
        : theme === 'serpent'
          ? 0xf97316
          : 0xfbbf24;
  const gatePostGeo = track(new THREE.BoxGeometry(0.42, 3.6, 0.42));
  const gateBarGeo = track(new THREE.BoxGeometry(0.32, 0.28, 3.8));
  const gateMat = track(
    new THREE.MeshStandardMaterial({
      color: gateAccent,
      emissive: gateAccent,
      emissiveIntensity: theme === 'neon_docks' ? 2.4 : 1.15,
      roughness: 0.28,
      metalness: 0.3,
    })
  );
  nightEmissiveMats.push({ mat: gateMat, day: 1.0, night: 2.6 });

  let lastClipIdx = -100;
  for (let i = 0; i < N; i += 14) {
    const s = samples[i];
    if (Math.abs(s.curvature) < 0.0082 || i - lastClipIdx < 85) continue;
    lastClipIdx = i;
    const outerSign = s.curvature > 0 ? -1 : 1; // outside clipping zone of turn
    const clipOff = outerSign * Math.max(4, roadHalfWidth - 2.4);
    const cx = s.point.x + s.right.x * clipOff;
    const cz = s.point.z + s.right.z * clipOff;
    const cy = s.point.y;
    clippingPoints.push({ x: cx, y: cy, z: cz, heading: s.heading });

    const edgeOff = outerSign * (guardrailOffset - 0.8);
    const post = new THREE.Mesh(gatePostGeo, gateMat);
    post.position.set(s.point.x + s.right.x * edgeOff, cy + 1.8, s.point.z + s.right.z * edgeOff);
    post.rotation.y = s.heading;
    group.add(post);

    const bar = new THREE.Mesh(gateBarGeo, gateMat);
    bar.position.set(s.point.x + s.right.x * edgeOff, cy + 3.45, s.point.z + s.right.z * edgeOff);
    bar.rotation.y = s.heading;
    group.add(bar);

    // Painted ground clipping zone stripe
    const stripeGeo = track(new THREE.PlaneGeometry(4.2, 12.0));
    const stripeMat = track(
      new THREE.MeshBasicMaterial({
        color: gateAccent,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.rotation.z = -s.heading;
    stripe.position.set(cx, cy + 0.055, cz);
    group.add(stripe);
  }

  // 2. Theme-specific distinct architectural landmarks (instanced for high mobile FPS)
  if (theme === 'drift_foundry') {
    // Warehouses, spectator stands, industrial drift pad markings & light towers
    const wallGeo = track(new THREE.BoxGeometry(28, 13, 18));
    const roofGeo = track(new THREE.BoxGeometry(30, 1.2, 20));
    const wallMat = track(new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.84, metalness: 0.22 }));
    const roofMat = track(new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.65, metalness: 0.5 }));
    const warehouses = 10;
    const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, warehouses);
    const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, warehouses);
    for (let i = 0; i < warehouses; i++) {
      const s = samples[Math.floor((i / warehouses) * N)];
      const side = i % 2 === 0 ? 1 : -1;
      const dist = guardrailOffset + 22 + (i % 3) * 8;
      dummy.position.set(s.point.x + s.right.x * side * dist, s.point.y + 6.5, s.point.z + s.right.z * side * dist);
      dummy.rotation.set(0, s.heading, 0);
      dummy.scale.set(1 + (i % 2) * 0.35, 0.85 + (i % 3) * 0.2, 1);
      dummy.updateMatrix();
      wallInst.setMatrixAt(i, dummy.matrix);
      dummy.position.y += 6.8;
      dummy.updateMatrix();
      roofInst.setMatrixAt(i, dummy.matrix);
    }
    wallInst.instanceMatrix.needsUpdate = true;
    roofInst.instanceMatrix.needsUpdate = true;
    group.add(wallInst, roofInst);

    // Wide painted tandem / circular drift pad markings in the central infield
    const padRingGeo = track(new THREE.RingGeometry(24, 27, 48));
    const padMat = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.45 }));
    const pad = new THREE.Mesh(padRingGeo, padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(35, 0.06, 25);
    group.add(pad);

    // Spectator stands along the main straight
    const standGeo = track(new THREE.BoxGeometry(8, 5.5, 42));
    const standMat = track(new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.78 }));
    const stand = new THREE.Mesh(standGeo, standMat);
    stand.position.set(-guardrailOffset - 10, 2.75, 0);
    group.add(stand);

    // Subtle concrete apron ground extending beyond road
    const apronGeo = track(new THREE.PlaneGeometry(760, 760));
    const apronMat = track(new THREE.MeshStandardMaterial({ color: 0x383e47, roughness: 0.9, metalness: 0.08 }));
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.35;
    apron.receiveShadow = true;
    group.add(apron);
  } else if (theme === 'neon_docks') {
    // Shipping container corridors, port gantry cranes & dark reflective dock water
    const contGeo = track(new THREE.BoxGeometry(3.2, 2.9, 12.2));
    const colors = [0xb91c1c, 0x1d4ed8, 0x047857, 0xd97706, 0x475569];
    const containerCount = 54;
    const contMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.35 }));
    const contInst = new THREE.InstancedMesh(contGeo, contMat, containerCount);
    const col = new THREE.Color();
    for (let i = 0; i < containerCount; i++) {
      const s = samples[Math.floor((i / containerCount) * N)];
      const side = i % 2 === 0 ? 1 : -1;
      const tier = i % 3 === 0 ? 1 : 0;
      const dist = guardrailOffset + 6.5 + (i % 2) * 4.2;
      dummy.position.set(
        s.point.x + s.right.x * side * dist,
        s.point.y + 1.45 + tier * 2.92,
        s.point.z + s.right.z * side * dist
      );
      dummy.rotation.set(0, s.heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      contInst.setMatrixAt(i, dummy.matrix);
      col.setHex(colors[i % colors.length]);
      contInst.setColorAt(i, col);
    }
    contInst.instanceMatrix.needsUpdate = true;
    if (contInst.instanceColor) contInst.instanceColor.needsUpdate = true;
    group.add(contInst);

    // Tall port crane silhouettes
    const craneLegGeo = track(new THREE.BoxGeometry(1.8, 36, 1.8));
    const craneBoomGeo = track(new THREE.BoxGeometry(1.4, 1.6, 38));
    const craneMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.72 }));
    const neonStripGeo = track(new THREE.BoxGeometry(0.28, 0.28, 18));
    const neonMat = track(new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 2.2 }));
    nightEmissiveMats.push({ mat: neonMat, day: 1.4, night: 2.6 });

    for (let i = 0; i < 6; i++) {
      const s = samples[Math.floor(((i + 0.3) / 6) * N)];
      const side = i % 2 === 0 ? 1 : -1;
      const cx = s.point.x + s.right.x * side * (guardrailOffset + 24);
      const cz = s.point.z + s.right.z * side * (guardrailOffset + 24);
      const cg = new THREE.Group();
      cg.position.set(cx, 0, cz);
      cg.rotation.y = s.heading + Math.PI * 0.5;
      const l1 = new THREE.Mesh(craneLegGeo, craneMat);
      l1.position.set(-4.5, 18, 0);
      const l2 = new THREE.Mesh(craneLegGeo, craneMat);
      l2.position.set(4.5, 18, 0);
      const boom = new THREE.Mesh(craneBoomGeo, craneMat);
      boom.position.set(0, 32, 6);
      const strip = new THREE.Mesh(neonStripGeo, neonMat);
      strip.position.set(0, 33, 6);
      cg.add(l1, l2, boom, strip);
      group.add(cg);
    }

    // Dark wet dock deck + deep harbor water surround (cheap, fast, no planar reflection pass)
    const deckGeo = track(new THREE.PlaneGeometry(760, 760));
    const deckMat = track(new THREE.MeshStandardMaterial({ color: 0x161d29, roughness: 0.42, metalness: 0.35 }));
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = -0.35;
    group.add(deck);
  } else if (theme === 'serpent') {
    // Rock formations, ridge overlooks, pine groves & mountain floor
    const rockGeo = track(new THREE.DodecahedronGeometry(9, 0));
    const rockMat = track(new THREE.MeshStandardMaterial({ color: 0x5c5b59, roughness: 0.94, metalness: 0.04 }));
    const count = 48;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, count);
    for (let i = 0; i < count; i++) {
      const s = samples[Math.floor((i / count) * N)];
      const side = i % 2 === 0 ? 1 : -1;
      const dist = guardrailOffset + 18 + (i % 4) * 11;
      const sc = 0.8 + (i % 5) * 0.38;
      dummy.position.set(s.point.x + s.right.x * side * dist, s.point.y - 2 + sc * 2.5, s.point.z + s.right.z * side * dist);
      dummy.rotation.set(i * 0.2, i * 0.7, 0);
      dummy.scale.set(sc * 1.2, sc * 1.6, sc);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    group.add(rocks);

    const floorGeo = track(new THREE.PlaneGeometry(1100, 1100));
    const floorMat = track(new THREE.MeshStandardMaterial({ color: 0x3b4d38, roughness: 0.95 }));
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.0;
    group.add(floor);
  } else if (theme === 'desert_drift') {
    // Expansive sunset sand floor, canyon mesas/buttes, and painted drift bowl apron
    const sandGeo = track(new THREE.PlaneGeometry(1200, 1200));
    const sandMat = track(new THREE.MeshStandardMaterial({ color: 0xc28a5b, roughness: 0.96, metalness: 0.02 }));
    const sand = new THREE.Mesh(sandGeo, sandMat);
    sand.rotation.x = -Math.PI / 2;
    sand.position.y = -0.35;
    sand.receiveShadow = true;
    group.add(sand);

    const mesaGeo = track(new THREE.CylinderGeometry(14, 24, 28, 7));
    const mesaMat = track(new THREE.MeshStandardMaterial({ color: 0x9b5a3c, roughness: 0.94 }));
    const mesas = new THREE.InstancedMesh(mesaGeo, mesaMat, 18);
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const rad = 430 + (i % 3) * 65;
      const h = 0.8 + (i % 4) * 0.45;
      dummy.position.set(Math.cos(ang) * rad + 70, 14 * h - 1, Math.sin(ang) * rad + 40);
      dummy.rotation.set(0, ang, 0);
      dummy.scale.set(1 + (i % 2) * 0.5, h, 1 + (i % 3) * 0.3);
      dummy.updateMatrix();
      mesas.setMatrixAt(i, dummy.matrix);
    }
    mesas.instanceMatrix.needsUpdate = true;
    group.add(mesas);

    // Wide infield drift bowl marker circle
    const bowlRingGeo = track(new THREE.RingGeometry(42, 46, 56));
    const bowlMat = track(new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.4 }));
    const bowl = new THREE.Mesh(bowlRingGeo, bowlMat);
    bowl.rotation.x = -Math.PI / 2;
    bowl.position.set(70, 0.06, -35);
    group.add(bowl);
  }

  return { clippingPoints, disposables, nightEmissiveMats };
}

/**
 * Bounded reusable chunk pool for Horizon Highway so endless runs reuse the
 * exact same meshes & materials with zero memory growth.
 */
export class HorizonRoadPool {
  public readonly group = new THREE.Group();
  private readonly chunks: Array<{
    container: THREE.Group;
    roadMat: THREE.MeshStandardMaterial;
    groundMat: THREE.MeshStandardMaterial;
    railMat: THREE.MeshStandardMaterial;
    arch: THREE.Group;
    leftProp: THREE.Mesh;
    rightProp: THREE.Mesh;
    currentIndex: number;
    propMat: THREE.MeshStandardMaterial;
  }> = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    const roadGeo = new THREE.PlaneGeometry(25, HORIZON_CHUNK_LENGTH_M + 0.5);
    roadGeo.rotateX(-Math.PI / 2);
    const groundGeo = new THREE.PlaneGeometry(260, HORIZON_CHUNK_LENGTH_M + 0.5);
    groundGeo.rotateX(-Math.PI / 2);
    const dashGeo = new THREE.PlaneGeometry(0.32, 4.5);
    dashGeo.rotateX(-Math.PI / 2);
    const railGeo = new THREE.BoxGeometry(0.55, 1.0, HORIZON_CHUNK_LENGTH_M + 0.4);
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.85 });
    const propGeo = new THREE.BoxGeometry(9, 14, 9);
    const archLegGeo = new THREE.BoxGeometry(0.9, 9.5, 0.9);
    const archBeamGeo = new THREE.BoxGeometry(27, 1.1, 1.2);
    this.disposables.push(roadGeo, groundGeo, dashGeo, railGeo, dashMat, propGeo, archLegGeo, archBeamGeo);

    for (let i = 0; i < HORIZON_VISIBLE_CHUNKS; i++) {
      const container = new THREE.Group();
      const roadMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.82, metalness: 0.08 });
      const groundMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.96 });
      const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.6 });
      const propMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78, metalness: 0.25 });
      const archMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.5 });
      this.disposables.push(roadMat, groundMat, railMat, propMat, archMat);

      const road = new THREE.Mesh(roadGeo, roadMat);
      road.receiveShadow = true;
      container.add(road);

      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.position.y = -0.15;
      container.add(ground);

      for (let d = 0; d < 4; d++) {
        const dz = -HORIZON_CHUNK_LENGTH_M * 0.375 + d * (HORIZON_CHUNK_LENGTH_M / 4);
        const dashL = new THREE.Mesh(dashGeo, dashMat);
        dashL.position.set(-4.2, 0.03, dz);
        const dashR = new THREE.Mesh(dashGeo, dashMat);
        dashR.position.set(4.2, 0.03, dz);
        container.add(dashL, dashR);
      }

      const railL = new THREE.Mesh(railGeo, railMat);
      railL.position.set(-13.2, 0.5, 0);
      const railR = new THREE.Mesh(railGeo, railMat);
      railR.position.set(13.2, 0.5, 0);
      container.add(railL, railR);

      const leftProp = new THREE.Mesh(propGeo, propMat);
      leftProp.position.set(-28, 7, 0);
      const rightProp = new THREE.Mesh(propGeo, propMat);
      rightProp.position.set(28, 7, 0);
      container.add(leftProp, rightProp);

      const arch = new THREE.Group();
      const legL = new THREE.Mesh(archLegGeo, archMat);
      legL.position.set(-13.2, 4.75, 0);
      const legR = new THREE.Mesh(archLegGeo, archMat);
      legR.position.set(13.2, 4.75, 0);
      const beam = new THREE.Mesh(archBeamGeo, archMat);
      beam.position.set(0, 9.2, 0);
      arch.add(legL, legR, beam);
      arch.visible = false;
      container.add(arch);

      this.group.add(container);
      this.chunks.push({
        container,
        roadMat,
        groundMat,
        railMat,
        arch,
        leftProp,
        rightProp,
        currentIndex: -1,
        propMat,
      });
    }

    this.update(0);
  }

  public update(playerZ: number): HorizonRegionSpec {
    // Player drives forward along -Z
    const baseChunk = Math.max(0, Math.floor(-playerZ / HORIZON_CHUNK_LENGTH_M) - 1);
    for (let i = 0; i < this.chunks.length; i++) {
      const targetIdx = baseChunk + i;
      const chunk = this.chunks[i];
      if (chunk.currentIndex === targetIdx) continue;
      chunk.currentIndex = targetIdx;
      const desc = describeHorizonChunk(targetIdx);
      chunk.container.position.set(0, 0, desc.startZ - HORIZON_CHUNK_LENGTH_M * 0.5);
      chunk.roadMat.color.setHex(desc.region.roadHex);
      chunk.groundMat.color.setHex(desc.region.groundHex);
      chunk.railMat.color.setHex(desc.region.accentHex);
      chunk.propMat.color.setHex(
        desc.region.propKind === 'mesa'
          ? 0x9b5a3c
          : desc.region.propKind === 'pine'
            ? 0x2d482f
            : desc.region.propKind === 'pylon'
              ? 0x1e293b
              : desc.region.propKind === 'tank'
                ? 0x475569
                : 0x334155
      );
      const scaleH = 0.65 + desc.seed * 1.4;
      chunk.leftProp.scale.set(0.8 + desc.seed * 0.6, scaleH, 0.8 + desc.seed * 0.6);
      chunk.leftProp.position.set(-24 - desc.seed * 14, 7 * scaleH, 0);
      chunk.rightProp.scale.set(0.8 + (1 - desc.seed) * 0.6, 0.6 + (1 - desc.seed) * 1.3, 0.9);
      chunk.rightProp.position.set(24 + (1 - desc.seed) * 14, 7 * (0.6 + (1 - desc.seed) * 1.3), 0);
      chunk.arch.visible = desc.hasArch;
    }
    const curDesc = describeHorizonChunk(Math.max(0, Math.floor(-playerZ / HORIZON_CHUNK_LENGTH_M)));
    return curDesc.region;
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
