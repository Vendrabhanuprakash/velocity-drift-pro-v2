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
const MAX_SPARKS = 140;
const MAX_SKIDMARKS = 900;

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

    this.disposables.push(puffGeo, puffMat, sparkGeo, sparkMat, skidGeo, skidMat);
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
  }

  public dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
