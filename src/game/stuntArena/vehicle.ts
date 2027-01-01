import type { CarId } from '../../types/racing';
import {
  FOUNDRY_RINGS,
  FOUNDRY_SPAWNS,
  FOUNDRY_TRUCK_COUNT,
  FOUNDRY_YARD_HALF_X,
  FOUNDRY_YARD_HALF_Z,
  FOUNDRY_PROPS,
  queryFoundrySurface,
  sampleFoundryTruck,
  type FoundrySector,
} from './arena';
import { FoundryCombo } from './scoring';

export interface FoundryInput {
  gas: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  drift: boolean;
  boost: boolean;
}

export interface FoundryCarPreset {
  id: CarId;
  name: string;
  accel: number;
  max: number;
  turn: number;
  grip: number;
  w: number;
  l: number;
  mass: number;
}

/**
 * Balanced Skyline Foundry simulation presets mapped 1:1 to Velocity Drift Pro's 8-car roster.
 * Pure data with zero DOM or Three.js dependencies so headless tests run directly in Node.
 */
export const FOUNDRY_CAR_PRESETS: Record<CarId, FoundryCarPreset> = {
  veloce_s7: {
    id: 'veloce_s7',
    name: 'Veloce S7',
    accel: 21,
    max: 44,
    turn: 1.95,
    grip: 5.5,
    w: 2.04,
    l: 4.5,
    mass: 0.96,
  },
  vortex_r35: {
    id: 'vortex_r35',
    name: 'Vortex R35',
    accel: 19,
    max: 40,
    turn: 2.2,
    grip: 4.9,
    w: 1.96,
    l: 4.4,
    mass: 1.08,
  },
  apex_gt9: {
    id: 'apex_gt9',
    name: 'Apex GT-9',
    accel: 22,
    max: 45,
    turn: 2.05,
    grip: 5.8,
    w: 2.0,
    l: 4.45,
    mass: 0.98,
  },
  titan_v8: {
    id: 'titan_v8',
    name: 'Titan V8',
    accel: 17,
    max: 42,
    turn: 1.65,
    grip: 3.7,
    w: 2.02,
    l: 4.72,
    mass: 1.35,
  },
  sakura_rz: {
    id: 'sakura_rz',
    name: 'Sakura RZ',
    accel: 20,
    max: 43,
    turn: 2.18,
    grip: 5.2,
    w: 1.94,
    l: 4.38,
    mass: 1.04,
  },
  stallion_500: {
    id: 'stallion_500',
    name: 'Stallion 500',
    accel: 20,
    max: 47,
    turn: 1.78,
    grip: 4.1,
    w: 2.02,
    l: 4.74,
    mass: 1.3,
  },
  vector_tr: {
    id: 'vector_tr',
    name: 'Vector TR',
    accel: 19.5,
    max: 39,
    turn: 2.5,
    grip: 6.1,
    w: 1.88,
    l: 4.12,
    mass: 1.0,
  },
  solstice_rf: {
    id: 'solstice_rf',
    name: 'Solstice RF',
    accel: 19,
    max: 38,
    turn: 2.35,
    grip: 5.4,
    w: 1.78,
    l: 3.88,
    mass: 0.85,
  },
};

export function emptyFoundryInput(): FoundryInput {
  return {
    gas: false,
    brake: false,
    left: false,
    right: false,
    drift: false,
    boost: false,
  };
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/**
 * Pure fixed-step Skyline Foundry vehicle & stunt physics simulation.
 * Used directly by unit tests and mirrors the exact surface/kicker/ring/catch rules
 * integrated into Velocity Drift Pro's Level 4 arena engine.
 */
export class FoundrySimulation {
  public x = FOUNDRY_SPAWNS.yard.x;
  public y = FOUNDRY_SPAWNS.yard.y;
  public z = FOUNDRY_SPAWNS.yard.z;
  public yaw = FOUNDRY_SPAWNS.yard.yaw;
  public vx = 0;
  public vy = 0;
  public vz = 0;
  public pitch = 0;
  public roll = 0;
  public grounded = 4;
  public time = 0;
  public wheel = 0;
  public steer = 0;
  public sector: FoundrySector = 'yard';
  public car: CarId = 'veloce_s7';
  public readonly combo = new FoundryCombo();
  public readonly broken = new Set<number>();
  public readonly passed = new Set<number>();
  public readonly near = new Set<number>();
  public driftTick = 0;
  public airDuration = 0;
  public airborne = false;
  public airPeak = 0;
  public boost = 100;
  public recover = 0;
  public hitCooldown = 0;

  public get speed(): number {
    return Math.hypot(this.vx, this.vz);
  }

  public reset(sector: FoundrySector = this.sector): void {
    const spawn = FOUNDRY_SPAWNS[sector];
    this.x = spawn.x;
    this.y = spawn.y;
    this.z = spawn.z;
    this.yaw = spawn.yaw;
    this.sector = sector;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.pitch = 0;
    this.roll = 0;
    this.wheel = 0;
    this.steer = 0;
    this.grounded = 4;
    this.airborne = false;
    this.airDuration = 0;
    this.airPeak = 0;
    this.driftTick = 0;
    this.recover = 0;
    this.hitCooldown = 0;
    this.boost = 100;
    this.broken.clear();
    this.passed.clear();
    this.near.clear();
    this.combo.resetRun();
  }

  public step(dt: number, input: FoundryInput): void {
    this.time += dt;
    this.combo.update(dt);
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);

    if (this.recover > 0) {
      this.recover -= dt;
      if (this.recover <= 0) {
        this.reset('sky');
      }
      return;
    }

    const preset = FOUNDRY_CAR_PRESETS[this.car];
    const steerInput = Number(input.left) - Number(input.right);
    const throttleInput = Number(input.gas) - Number(input.brake);
    this.steer = steerInput * 0.43;

    const prevX = this.x;
    const prevY = this.y;
    const prevZ = this.z;
    const wasGrounded = this.grounded > 0;
    const forwardSpeed = this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw);

    if (wasGrounded) {
      const steerFactor = clamp(this.speed / 9, 0, 1) * (forwardSpeed < -0.8 ? -1 : 1);
      this.yaw += steerInput * preset.turn * steerFactor * dt * (input.drift ? 1.3 : 1);
      const sy = Math.sin(this.yaw);
      const cy = Math.cos(this.yaw);
      const rx = cy;
      const rz = -sy;

      let localFwd = this.vx * sy + this.vz * cy;
      let localLat = this.vx * rx + this.vz * rz;
      const boosting = input.boost && input.gas && this.boost > 0;

      localFwd += throttleInput * preset.accel * dt * (boosting ? 1.65 : 1);
      localFwd *= Math.exp(-dt * (throttleInput ? 0.11 : 0.75));
      localFwd = clamp(localFwd, -12, preset.max * (boosting ? 1.18 : 1));
      localLat *= Math.exp(-dt * (input.drift ? 1.05 : preset.grip));

      this.vx = sy * localFwd + rx * localLat;
      this.vz = cy * localFwd + rz * localLat;
      this.boost = clamp(this.boost + dt * (boosting ? -25 : 9), 0, 100);

      const slipAngle = Math.abs(Math.atan2(localLat, Math.max(1, Math.abs(localFwd))));
      if (this.speed > 7 && slipAngle > 0.14 && input.drift) {
        this.combo.drift += dt;
        this.driftTick += dt;
        if (this.driftTick > 0.65) {
          this.combo.add('drift', 65, 'DRIFT');
          this.driftTick = 0;
        }
      } else {
        this.combo.drift = 0;
        this.driftTick = 0;
      }
    } else {
      this.yaw += steerInput * dt * 0.52;
      this.pitch *= Math.exp(-dt * 1.8);
      this.roll *= Math.exp(-dt * 2.8);
      this.boost = Math.min(100, this.boost + dt * 6);
    }

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.wheel += (this.speed * dt) / 0.37;

    const prevGround = queryFoundrySurface(prevX, prevZ, prevY + 0.75);
    const nextGround = queryFoundrySurface(
      this.x,
      this.z,
      prevY + Math.max(0.8, this.speed * dt * 1.7)
    );

    this.grounded = 0;
    if (
      wasGrounded &&
      nextGround.surface &&
      Math.abs(nextGround.h - prevY) < Math.max(0.5, this.speed * dt * 1.8) &&
      nextGround.h >= prevY - 0.6
    ) {
      this.y = nextGround.h;
      this.vy = (nextGround.h - prevY) / dt;
    } else {
      if (wasGrounded && prevGround.surface) {
        this.vy = clamp(
          prevGround.surface.sx * this.vx + prevGround.surface.sz * this.vz,
          -28,
          25
        );
        if (prevGround.surface.id === 'gap-kicker' && this.vz > 8) {
          this.vz = Math.min(20, this.vz);
          this.vy = 6.5;
        }
        if (prevGround.surface.id === 'mega-kicker' && this.vx > 8) {
          this.vx = 26;
          this.vy = 16;
        }
      }
      this.vy -= 19 * dt;
      this.y += this.vy * dt;

      const landed = queryFoundrySurface(this.x, this.z, Math.max(prevY + 0.08, this.y + 0.08));
      if (landed.surface && this.vy <= 0 && this.y <= landed.h) {
        this.y = landed.h;
        this.vy = 0;
      }
    }

    const support = queryFoundrySurface(this.x, this.z, this.y + 0.3);
    if (
      support.surface &&
      Math.abs(support.h - this.y) < 0.13 &&
      this.vy <= Math.max(1, this.speed * 1.6)
    ) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const lx = sx * preset.w * 0.43;
          const lz = sz * preset.l * 0.34;
          const wx = this.x + lx * Math.cos(this.yaw) + lz * Math.sin(this.yaw);
          const wz = this.z - lx * Math.sin(this.yaw) + lz * Math.cos(this.yaw);
          const wheelHit = queryFoundrySurface(wx, wz, this.y + 1.6);
          const planeY =
            this.y +
            (wx - this.x) * support.surface.sx +
            (wz - this.z) * support.surface.sz;
          if (wheelHit.surface && Math.abs(wheelHit.h - planeY) < 0.42) {
            this.grounded++;
          }
        }
      }

      if (this.grounded > 0) {
        if (support.surface.kind === 'catch') {
          this.combo.last = 'MAGNETIC RECOVERY';
          this.recover = 0.55;
          this.vx = 0;
          this.vz = 0;
          return;
        }
        this.sector = support.surface.sector;
        this.pitch = -Math.atan(
          support.surface.sx * Math.sin(this.yaw) + support.surface.sz * Math.cos(this.yaw)
        );
        this.roll = Math.atan(
          support.surface.sx * Math.cos(this.yaw) - support.surface.sz * Math.sin(this.yaw)
        );
      }
    }

    if (this.grounded > 0) {
      if (this.airborne) {
        if (this.airDuration > 0.35) {
          this.combo.add('air', Math.round(this.airDuration * 100), 'AIR TIME');
          if (this.grounded === 4 && Math.abs(this.pitch) < 0.4) {
            const isBonus = support.surface?.kind === 'bonus';
            this.combo.add('landing', isBonus ? 450 : 150, isBonus ? 'HIGH DECK ×3' : 'CLEAN LANDING');
          }
        }
        this.airborne = false;
        this.combo.air = 0;
        this.airDuration = 0;
        this.passed.clear();
      }
    } else {
      if (!this.airborne) {
        this.airborne = true;
        this.airDuration = 0;
        this.airPeak = this.y;
      }
      this.airDuration += dt;
      this.airPeak = Math.max(this.airPeak, this.y);
      this.combo.air = this.airDuration;
    }

    // Sky boost ring crossings
    for (let i = 0; i < FOUNDRY_RINGS.length; i++) {
      const ring = FOUNDRY_RINGS[i];
      if (!this.passed.has(i) && ((prevX <= ring.x && this.x >= ring.x) || (prevX >= ring.x && this.x <= ring.x))) {
        const frac = (ring.x - prevX) / (this.x - prevX || 1);
        const crossY = prevY + (this.y - prevY) * frac + 0.65;
        const crossZ = prevZ + (this.z - prevZ) * frac;
        if (Math.hypot(crossY - ring.y, crossZ - ring.z) < ring.r - 0.55) {
          this.passed.add(i);
          this.combo.add('ring', 250, 'BOOST RING');
          this.boost = 100;
          this.vx += Math.sign(this.vx || 1) * 3;
        }
      }
    }

    // Yard truck contacts & near misses
    for (let i = 0; i < FOUNDRY_TRUCK_COUNT; i++) {
      const truck = sampleFoundryTruck(i, this.time);
      const dx = this.x - truck.x;
      const dz = this.z - truck.z;
      const localX = dx * Math.cos(truck.yaw) - dz * Math.sin(truck.yaw);
      const localZ = dx * Math.sin(truck.yaw) + dz * Math.cos(truck.yaw);
      const dist = Math.hypot(
        Math.max(0, Math.abs(localX) - 1.35),
        Math.max(0, Math.abs(localZ) - 3.4)
      );

      if (this.y < 3 && dist < 1.05 && this.hitCooldown === 0) {
        this.vx *= -0.27;
        this.vz *= -0.27;
        this.hitCooldown = 0.7;
        this.combo.chain = 0;
        this.combo.timer = 0;
        this.combo.last = 'TRAFFIC CONTACT';
        this.combo.cooldown = 2.0;
        this.near.add(i);
      } else if (this.y < 3 && dist < 4 && this.speed > 7 && !this.near.has(i)) {
        this.near.add(i);
        this.combo.add('nearMiss', 100, 'NEAR MISS');
      }
      if (dist > 7) {
        this.near.delete(i);
      }
    }

    // Mid-tier breakable props
    for (let i = 0; i < FOUNDRY_PROPS.length; i++) {
      const prop = FOUNDRY_PROPS[i];
      if (
        !this.broken.has(prop.id) &&
        Math.abs(this.y - prop.y) < 1.5 &&
        Math.hypot(this.x - prop.x, this.z - prop.z) < 1.7 &&
        this.speed > 3
      ) {
        this.broken.add(prop.id);
        this.combo.add('breakable', 35, 'PROP HIT');
        this.vx *= 0.94;
        this.vz *= 0.94;
      }
    }

    // Safety bounds & non-finite reset
    if (
      !Number.isFinite(this.x + this.y + this.z) ||
      this.y < -12 ||
      Math.abs(this.x) > FOUNDRY_YARD_HALF_X ||
      Math.abs(this.z) > FOUNDRY_YARD_HALF_Z
    ) {
      this.reset();
    }
  }
}
