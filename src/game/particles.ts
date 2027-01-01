import * as THREE from 'three';
import { ProceduralTextures } from './textures';

type ParticleKind = 'smoke' | 'dust' | 'exhaust' | 'nitro' | 'spark';

interface ParticleSlot {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  sizeStart: number;
  sizeEnd: number;
  baseAlpha: number;
}

const MAX_PUFFS = 320;
const MAX_SPARKS = 200;
const MAX_SKIDMARKS = 900;
const MAX_CONFETTI = 260;

interface ConfettiSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  phase: number;
  age: number;
  maxAge: number;
  scale: number;
}

const CONFETTI_COLORS = [0xffbe0b, 0x00b8d9, 0xf0f2f5, 0xef4444, 0x22c55e, 0xffd147];

export class EffectsSystem {
  public readonly group = new THREE.Group();

  private puffMesh: THREE.InstancedMesh;
  private puffSlots: ParticleSlot[] = [];
  private puffCursor = 0;
  private puffAlphas: Float32Array;
  private puffAlphaAttr: THREE.InstancedBufferAttribute;

  private sparkMesh: THREE.InstancedMesh;
  private sparkSlots: ParticleSlot[] = [];
  private sparkCursor = 0;
  private readonly sparkDirection = new THREE.Vector3();
  private readonly sparkUp = new THREE.Vector3(0, 1, 0);

  private skidMesh: THREE.InstancedMesh;
  private skidCursor = 0;

  private confettiMesh: THREE.InstancedMesh;
  private confettiSlots: ConfettiSlot[] = [];
  private confettiCursor = 0;
  private confettiDirty = false;

  private readonly dummy = new THREE.Object3D();
  private readonly colorTmp = new THREE.Color();
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(textures: ProceduralTextures) {
    // 1. Pooled Soft Fading Billboards for Tire Smoke, Exhaust Wisps, Nitro Plumes & Dirt Dust
    const puffGeo = new THREE.PlaneGeometry(1, 1);
    this.puffAlphas = new Float32Array(MAX_PUFFS);
    this.puffAlphaAttr = new THREE.InstancedBufferAttribute(this.puffAlphas, 1);
    this.puffAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    puffGeo.setAttribute('aAlpha', this.puffAlphaAttr);

    const puffMat = new THREE.MeshBasicMaterial({
      map: textures.smokeParticleMap,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    // Per-instance smooth opacity fade without extra draw calls
    puffMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aAlpha;\nvarying float vPuffAlpha;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvPuffAlpha = aAlpha;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying float vPuffAlpha;'
        )
        .replace(
          '#include <dithering_fragment>',
          'gl_FragColor.a *= vPuffAlpha;\n#include <dithering_fragment>'
        );
    };

    this.puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, MAX_PUFFS);
    this.puffMesh.frustumCulled = false;
    this.puffMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_PUFFS; i++) {
      this.puffSlots.push({
        active: false,
        kind: 'smoke',
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 1,
        sizeStart: 0.5,
        sizeEnd: 2.2,
        baseAlpha: 0.5,
      });
      this.puffAlphas[i] = 0;
      this.puffMesh.setMatrixAt(i, zeroMat);
      this.puffMesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.puffMesh.computeBoundingSphere();
    this.group.add(this.puffMesh);

    // 2. Pooled Crash Sparks
    const sparkGeo = new THREE.CylinderGeometry(0.25, 0.5, 1, 4);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparkSlots.push({
        active: false,
        kind: 'spark',
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.5,
        sizeStart: 0.6,
        sizeEnd: 0.1,
        baseAlpha: 1,
      });
      this.sparkMesh.setMatrixAt(i, zeroMat);
      this.sparkMesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.sparkMesh.computeBoundingSphere();
    this.group.add(this.sparkMesh);

    // 3. Persistent Ring Buffer of Asphalt Skid Marks
    const skidGeo = new THREE.PlaneGeometry(0.32, 1.35);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0b0d12,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, MAX_SKIDMARKS);
    this.skidMesh.frustumCulled = false;
    for (let i = 0; i < MAX_SKIDMARKS; i++) {
      this.skidMesh.setMatrixAt(i, zeroMat);
    }
    this.skidMesh.computeBoundingSphere();
    this.group.add(this.skidMesh);

    // 4. Pooled Metallic Confetti Ribbons for Finish Celebration
    const confettiGeo = new THREE.PlaneGeometry(0.18, 0.34);
    const confettiMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, MAX_CONFETTI);
    this.confettiMesh.frustumCulled = false;
    this.confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_CONFETTI; i++) {
      this.confettiSlots.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        phase: 0,
        age: 0,
        maxAge: 3,
        scale: 1,
      });
      this.confettiMesh.setMatrixAt(i, zeroMat);
      this.confettiMesh.setColorAt(i, new THREE.Color(CONFETTI_COLORS[i % CONFETTI_COLORS.length]));
    }
    this.confettiMesh.computeBoundingSphere();
    this.group.add(this.confettiMesh);

    this.disposables.push(puffGeo, puffMat, sparkGeo, sparkMat, skidGeo, skidMat, confettiGeo, confettiMat);
  }

  private allocPuff(
    kind: ParticleKind,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxAge: number,
    sizeStart: number,
    sizeEnd: number,
    colorHex: number,
    baseAlpha: number
  ): void {
    const idx = this.puffCursor;
    this.puffCursor = (this.puffCursor + 1) % MAX_PUFFS;
    const slot = this.puffSlots[idx];
    slot.active = true;
    slot.kind = kind;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.sizeStart = sizeStart;
    slot.sizeEnd = sizeEnd;
    slot.baseAlpha = baseAlpha;
    this.puffAlphas[idx] = baseAlpha;

    this.colorTmp.setHex(colorHex);
    this.puffMesh.setColorAt(idx, this.colorTmp);
    if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
  }

  public spawnTireSmoke(x: number, y: number, z: number, vx: number, vz: number): void {
    this.allocPuff(
      'smoke',
      x + (Math.random() - 0.5) * 0.25,
      y + 0.18,
      z + (Math.random() - 0.5) * 0.25,
      vx * 0.15 + (Math.random() - 0.5) * 1.4,
      1.2 + Math.random() * 0.9,
      vz * 0.15 + (Math.random() - 0.5) * 1.4,
      0.58 + Math.random() * 0.25,
      0.55,
      2.4,
      0xe2e8f0,
      0.52
    );
  }

  public spawnExhaustSmoke(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    isBoosting: boolean
  ): void {
    if (isBoosting) {
      this.allocPuff(
        'nitro',
        x + (Math.random() - 0.5) * 0.12,
        y + (Math.random() - 0.5) * 0.08,
        z + (Math.random() - 0.5) * 0.12,
        vx * 0.18 + (Math.random() - 0.5) * 0.6,
        0.35 + Math.random() * 0.45,
        vz * 0.18 + (Math.random() - 0.5) * 0.6,
        0.26 + Math.random() * 0.14,
        0.34,
        1.15,
        Math.random() > 0.35 ? 0x7dd3fc : 0xdbeafe,
        0.58
      );
    } else {
      this.allocPuff(
        'exhaust',
        x + (Math.random() - 0.5) * 0.1,
        y + (Math.random() - 0.5) * 0.06,
        z + (Math.random() - 0.5) * 0.1,
        vx * 0.1 + (Math.random() - 0.5) * 0.45,
        0.3 + Math.random() * 0.35,
        vz * 0.1 + (Math.random() - 0.5) * 0.45,
        0.38 + Math.random() * 0.16,
        0.26,
        0.92,
        0xcbd5e1,
        0.26
      );
    }
  }

  public spawnDirtDust(x: number, y: number, z: number, vx: number, vz: number): void {
    this.allocPuff(
      'dust',
      x + (Math.random() - 0.5) * 0.35,
      y + 0.22,
      z + (Math.random() - 0.5) * 0.35,
      vx * 0.2 + (Math.random() - 0.5) * 2.2,
      1.6 + Math.random() * 1.3,
      vz * 0.2 + (Math.random() - 0.5) * 2.2,
      0.6 + Math.random() * 0.3,
      0.65,
      2.6,
      0x967752,
      0.56
    );
  }

  public spawnCrashSparks(x: number, y: number, z: number, count = 28): void {
    for (let i = 0; i < count; i++) {
      const slot = this.sparkSlots[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
      slot.active = true;
      slot.kind = 'spark';
      slot.x = x + (Math.random() - 0.5) * 0.6;
      slot.y = y + 0.55 + Math.random() * 0.4;
      slot.z = z + (Math.random() - 0.5) * 0.6;
      const angle = Math.random() * Math.PI * 2;
      const speed = 6 + Math.random() * 14;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = 3.5 + Math.random() * 7.5;
      slot.vz = Math.sin(angle) * speed;
      slot.age = 0;
      slot.maxAge = 0.18 + Math.random() * 0.24;
      slot.sizeStart = 0.9 + Math.random() * 0.6;
      slot.sizeEnd = 0.08;
    }
  }

  public spawnLandingBurst(x: number, y: number, z: number, intensity = 1): void {
    const k = Math.min(2, Math.max(0.4, intensity));
    const puffCount = Math.round(7 * k);
    for (let i = 0; i < puffCount; i++) {
      const a = (i / puffCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = (2.6 + Math.random() * 3.8) * k;
      this.allocPuff(
        'dust',
        x + Math.cos(a) * 1.1,
        y + 0.2,
        z + Math.sin(a) * 1.1,
        Math.cos(a) * spd,
        1.1 + Math.random() * 1.4,
        Math.sin(a) * spd,
        0.55 + Math.random() * 0.25,
        0.7,
        2.5 * Math.min(1.4, k),
        0xd6d3cd,
        0.44
      );
    }
    const sparkCount = Math.round(10 * k);
    for (let i = 0; i < sparkCount; i++) {
      const slot = this.sparkSlots[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
      slot.active = true;
      slot.kind = 'spark';
      slot.x = x + (Math.random() - 0.5) * 1.6;
      slot.y = y + 0.16;
      slot.z = z + (Math.random() - 0.5) * 1.6;
      const a = Math.random() * Math.PI * 2;
      const spd = (5 + Math.random() * 10) * k;
      slot.vx = Math.cos(a) * spd;
      slot.vy = 2.4 + Math.random() * 4.5 * k;
      slot.vz = Math.sin(a) * spd;
      slot.age = 0;
      slot.maxAge = 0.26 + Math.random() * 0.22;
      slot.sizeStart = 0.72;
      slot.sizeEnd = 0.08;
    }
  }

  public addSkidMark(x: number, y: number, z: number, yawAngle: number): void {
    const idx = this.skidCursor;
    this.skidCursor = (this.skidCursor + 1) % MAX_SKIDMARKS;

    this.dummy.position.set(x, y + 0.035, z);
    this.dummy.rotation.set(0, yawAngle, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    this.skidMesh.setMatrixAt(idx, this.dummy.matrix);
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  public spawnCelebrationConfetti(
    x: number,
    y: number,
    z: number,
    count = 56,
    goldHeavy = false
  ): void {
    const clamped = Math.min(count, MAX_CONFETTI);
    for (let i = 0; i < clamped; i++) {
      const slot = this.confettiSlots[this.confettiCursor];
      this.confettiCursor = (this.confettiCursor + 1) % MAX_CONFETTI;
      const angle = Math.random() * Math.PI * 2;
      const spread = 1.6 + Math.random() * 5.8;
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 2.2;
      slot.y = y + 0.6 + Math.random() * 0.8;
      slot.z = z + (Math.random() - 0.5) * 2.2;
      slot.vx = Math.cos(angle) * spread;
      slot.vy = 6.2 + Math.random() * 6.8;
      slot.vz = Math.sin(angle) * spread;
      slot.rx = Math.random() * Math.PI * 2;
      slot.ry = Math.random() * Math.PI * 2;
      slot.rz = Math.random() * Math.PI * 2;
      slot.vrx = (Math.random() - 0.5) * 14;
      slot.vry = (Math.random() - 0.5) * 12;
      slot.vrz = (Math.random() - 0.5) * 14;
      slot.phase = Math.random() * Math.PI * 2;
      slot.age = 0;
      slot.maxAge = 3.2 + Math.random() * 1.8;
      slot.scale = 0.75 + Math.random() * 0.75;

      const colorHex =
        goldHeavy && Math.random() < 0.55
          ? Math.random() < 0.5
            ? 0xffbe0b
            : 0xffd147
          : CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
      this.colorTmp.setHex(colorHex);
      this.confettiMesh.setColorAt(
        (this.confettiCursor + MAX_CONFETTI - 1) % MAX_CONFETTI,
        this.colorTmp
      );
    }
    if (this.confettiMesh.instanceColor) this.confettiMesh.instanceColor.needsUpdate = true;
    this.confettiDirty = true;
  }

  public spawnFireworkBurst(x: number, y: number, z: number, colorHex = 0xffbe0b, count = 26): void {
    // Crisp glowing spark burst rising in a sphere + subtle flash puff
    this.allocPuff(
      'nitro',
      x,
      y,
      z,
      0,
      0.5,
      0,
      0.42,
      1.1,
      4.2,
      colorHex,
      0.72
    );
    for (let i = 0; i < count; i++) {
      const slot = this.sparkSlots[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 7 + Math.random() * 11;
      slot.active = true;
      slot.kind = 'spark';
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = Math.sin(phi) * Math.cos(theta) * spd;
      slot.vy = Math.cos(phi) * spd + 2.0;
      slot.vz = Math.sin(phi) * Math.sin(theta) * spd;
      slot.age = 0;
      slot.maxAge = 0.52 + Math.random() * 0.36;
      slot.sizeStart = 1.25 + Math.random() * 0.65;
      slot.sizeEnd = 0.14;
    }
  }

  public clearCelebration(): void {
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_CONFETTI; i++) {
      this.confettiSlots[i].active = false;
      this.confettiMesh.setMatrixAt(i, zeroMat);
    }
    this.confettiMesh.instanceMatrix.needsUpdate = true;
    this.confettiDirty = false;
    this.confettiCursor = 0;
  }

  public clearSkidMarks(): void {
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_SKIDMARKS; i++) {
      this.skidMesh.setMatrixAt(i, zeroMat);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.skidCursor = 0;
  }

  public update(dt: number, camera: THREE.Camera): void {
    let puffDirty = false;
    for (let i = 0; i < MAX_PUFFS; i++) {
      const s = this.puffSlots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        this.puffAlphas[i] = 0;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.puffMesh.setMatrixAt(i, this.dummy.matrix);
        puffDirty = true;
        continue;
      }
      const p = s.age / s.maxAge;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vy *= 0.96;

      // Smooth fade-in and fade-out envelope
      const fadeIn = Math.min(1, p * 6.0);
      const fadeOut = (1 - p) * (1 - p);
      this.puffAlphas[i] = s.baseAlpha * fadeIn * fadeOut;

      const sz = THREE.MathUtils.lerp(s.sizeStart, s.sizeEnd, p);
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.quaternion.copy(camera.quaternion);
      this.dummy.scale.set(sz, sz, sz);
      this.dummy.updateMatrix();
      this.puffMesh.setMatrixAt(i, this.dummy.matrix);
      puffDirty = true;
    }
    if (puffDirty) {
      this.puffMesh.instanceMatrix.needsUpdate = true;
      this.puffAlphaAttr.needsUpdate = true;
    }

    let sparkDirty = false;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = this.sparkSlots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
        sparkDirty = true;
        continue;
      }
      const p = s.age / s.maxAge;
      s.vy -= 18 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;

      const sz = THREE.MathUtils.lerp(s.sizeStart, s.sizeEnd, p);
      this.dummy.position.set(s.x, s.y, s.z);
      this.sparkDirection.set(s.vx, s.vy, s.vz).normalize();
      this.dummy.quaternion.setFromUnitVectors(this.sparkUp, this.sparkDirection);
      this.dummy.scale.set(0.035 * sz, Math.max(0.04, sz * 0.48), 0.035 * sz);
      this.colorTmp.setRGB(1, 0.85 - p * 0.65, 0.45 * (1 - p)).multiplyScalar(1.4 * (1 - p));
      this.sparkMesh.setColorAt(i, this.colorTmp);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      sparkDirty = true;
    }
    if (sparkDirty) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    }

    let cDirty = this.confettiDirty;
    for (let i = 0; i < MAX_CONFETTI; i++) {
      const c = this.confettiSlots[i];
      if (!c.active) continue;
      c.age += dt;
      if (c.age >= c.maxAge) {
        c.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.confettiMesh.setMatrixAt(i, this.dummy.matrix);
        cDirty = true;
        continue;
      }
      const p = c.age / c.maxAge;
      // Realistic air drag, gravity & lateral flutter
      const drag = Math.exp(-1.9 * dt);
      c.vx *= drag;
      c.vz *= drag;
      c.vy -= 9.5 * dt;
      if (c.vy < -2.6) c.vy = -2.6;
      const sway = Math.sin(c.age * 7.5 + c.phase) * 1.4;
      c.x += (c.vx + sway * 0.45) * dt;
      c.y += c.vy * dt;
      c.z += (c.vz + Math.cos(c.age * 6.2 + c.phase) * 0.45) * dt;
      c.rx += c.vrx * dt;
      c.ry += c.vry * dt;
      c.rz += c.vrz * dt;

      const fade = p > 0.75 ? Math.max(0, 1 - (p - 0.75) / 0.25) : 1;
      const sz = c.scale * fade;
      this.dummy.position.set(c.x, c.y, c.z);
      this.dummy.rotation.set(c.rx, c.ry, c.rz);
      this.dummy.scale.set(sz, sz, sz);
      this.dummy.updateMatrix();
      this.confettiMesh.setMatrixAt(i, this.dummy.matrix);
      cDirty = true;
    }
    if (cDirty) {
      this.confettiMesh.instanceMatrix.needsUpdate = true;
      this.confettiDirty = false;
    }
  }

  public dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
