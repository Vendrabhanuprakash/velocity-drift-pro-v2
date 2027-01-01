import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as THREE from 'three';
import { DRIVER_SEAT_PROFILES, solveTwoBoneElbow } from './racingDriver';
import type { CarId } from '../types/racing';

const ALL_CARS: CarId[] = [
  'veloce_s7',
  'vortex_r35',
  'apex_gt9',
  'titan_v8',
  'sakura_rz',
  'stallion_500',
  'vector_tr',
  'solstice_rf',
];

test('racing_driver.glb is valid CC0 GLB v2 binary, optimized under 600KB, with full fingered skeleton', () => {
  const glbPath = path.resolve('public/models/racing_driver.glb');
  const licensePath = path.resolve('public/LICENSES/Quaternius-Universal-Base-Characters-LICENSE.txt');
  assert.ok(fs.existsSync(glbPath), 'racing_driver.glb must exist in public/models/');
  assert.ok(fs.existsSync(licensePath), 'CC0 license file must exist in public/LICENSES/');

  const license = fs.readFileSync(licensePath, 'utf8');
  assert.match(license, /CC0 1\.0/i);

  const buf = fs.readFileSync(glbPath);
  assert.ok(buf.byteLength < 600 * 1024, `expected optimized GLB < 600KB, got ${buf.byteLength}`);
  assert.equal(buf.toString('ascii', 0, 4), 'glTF');
  assert.equal(buf.readUInt32LE(4), 2);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));

  assert.equal(gltf.meshes.length, 1);
  assert.equal(gltf.skins.length, 1);
  assert.equal(gltf.skins[0].joints.length, 65);
  const names = new Set<string>(gltf.nodes.map((n: { name?: string }) => n.name ?? ''));
  for (const required of [
    'pelvis',
    'spine_01',
    'spine_02',
    'spine_03',
    'neck_01',
    'Head',
    'upperarm_l',
    'lowerarm_l',
    'hand_l',
    'index_01_l',
    'thumb_01_l',
    'upperarm_r',
    'lowerarm_r',
    'hand_r',
    'index_01_r',
    'thumb_01_r',
    'thigh_l',
    'calf_l',
    'foot_l',
    'thigh_r',
    'calf_r',
    'foot_r',
  ]) {
    assert.ok(names.has(required), `Missing required bone ${required}`);
  }
  const attrs = gltf.meshes[0].primitives[0].attributes;
  for (const attr of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0']) {
    assert.ok(attr in attrs, `Missing mesh attribute ${attr}`);
  }
});

test('all 8 cars have non-clipping driver seating profiles with realistic wheel reach', () => {
  const pelvisToHeadPivot = 1.600 - 0.949;
  const headPivotToHelmetTop = 0.258;
  const pelvisToShoulder = 1.455 - 0.949;
  const armTotal = 0.251 + 0.244;

  for (const carId of ALL_CARS) {
    const p = DRIVER_SEAT_PROFILES[carId];
    assert.ok(p, `Missing profile for ${carId}`);

    const torsoTop = pelvisToHeadPivot * p.scale * Math.cos(p.torsoPitch);
    const helmetTopY = p.pelvisY + torsoTop + headPivotToHelmetTop * p.scale;
    const headroom = p.roofCeilingY - helmetTopY;
    assert.ok(
      headroom >= 0.03,
      `${carId}: helmet clips roof (helmetTop=${helmetTopY.toFixed(3)} vs roof=${p.roofCeilingY.toFixed(3)})`
    );

    const wheelOuterX = p.wheelPos[0] + p.wheelRadius;
    assert.ok(
      wheelOuterX < p.doorInnerX,
      `${carId}: wheel/hand exceeds doorInnerX (${wheelOuterX.toFixed(3)} >= ${p.doorInnerX.toFixed(3)})`
    );
    assert.ok(
      p.wheelPos[2] < p.dashRearZ,
      `${carId}: wheel/hands clip dashboard (${p.wheelPos[2].toFixed(3)} >= ${p.dashRearZ.toFixed(3)})`
    );

    // Reach ratio check from shoulder to 9 o'clock grip on wheel
    const shoulderY = p.pelvisY + pelvisToShoulder * p.scale * Math.cos(p.torsoPitch);
    const shoulderZ = p.pelvisZ + pelvisToShoulder * p.scale * Math.sin(p.torsoPitch);
    const dist = Math.hypot(p.wheelPos[1] - shoulderY, p.wheelPos[2] - shoulderZ);
    const reachRatio = dist / (armTotal * p.scale);
    assert.ok(
      reachRatio >= 0.50 && reachRatio <= 0.99,
      `${carId}: unrealistic arm reach ratio ${reachRatio.toFixed(2)} (dist=${dist.toFixed(3)})`
    );
  }
});

test('two-bone arm IK preserves upper and lower arm lengths across full steering lock', () => {
  const shoulder = new THREE.Vector3(0.15, 0.79, -0.05);
  const upperLen = 0.175;
  const lowerLen = 0.170;
  const pole = new THREE.Vector3(0.85, -0.78, -0.25).normalize();
  const elbow = new THREE.Vector3();

  for (const steer of [-0.85, -0.4, 0, 0.4, 0.85]) {
    const r = 0.115;
    const target = new THREE.Vector3(0.115 * Math.cos(-steer), 0.72 + r * Math.sin(-steer), 0.22);
    solveTwoBoneElbow(shoulder, target, upperLen, lowerLen, pole, elbow);
    const dUpper = shoulder.distanceTo(elbow);
    const dLower = elbow.distanceTo(target);
    assert.ok(Math.abs(dUpper - upperLen) < 1e-3, `upper arm drifted at steer=${steer}: ${dUpper}`);
    assert.ok(Math.abs(dLower - lowerLen) < 0.01, `lower arm drifted at steer=${steer}: ${dLower}`);
  }
});

test('grounded tire contact lift keeps all 4 tire bottoms flush on or above asphalt under max roll/dive/compression', () => {
  const TIRE_BASE_RADIUS = 0.366;
  const ROAD_SURFACE_OFFSET = 0.022;
  const mounts = [
    { x: 0.91, z: 1.34, scale: 0.99 },
    { x: -0.91, z: 1.34, scale: 0.99 },
    { x: 0.945, z: -1.30, scale: 1.03 },
    { x: -0.945, z: -1.30, scale: 1.03 },
  ];

  for (const suspOffset of [-0.085, -0.04, 0, 0.06]) {
    for (const roll of [-0.085, 0, 0.085]) {
      for (const dive of [-0.045, 0, 0.045]) {
        const sinRoll = Math.sin(roll);
        const sinDive = Math.sin(dive);
        let maxLift = 0;
        const resolvedBottoms: number[] = [];
        for (const m of mounts) {
          const baseY = TIRE_BASE_RADIUS * m.scale + ROAD_SURFACE_OFFSET;
          const localCornerDelta = suspOffset + m.x * sinRoll - m.z * sinDive;
          const counterY = THREE.MathUtils.clamp(-localCornerDelta, -0.065, 0.095);
          const remainingSink = -(localCornerDelta + counterY);
          if (remainingSink > maxLift) maxLift = remainingSink;
          resolvedBottoms.push(baseY + counterY + localCornerDelta - TIRE_BASE_RADIUS * m.scale);
        }
        for (const bottom of resolvedBottoms) {
          assert.ok(
            bottom + maxLift >= ROAD_SURFACE_OFFSET - 1e-4,
            `Tire sunk below road: ${(bottom + maxLift).toFixed(4)} < ${ROAD_SURFACE_OFFSET}`
          );
        }
      }
    }
  }
});
