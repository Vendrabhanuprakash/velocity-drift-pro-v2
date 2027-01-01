import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOUNDRY_LANE_COUNT,
  FOUNDRY_PROPS,
  FOUNDRY_RINGS,
  FOUNDRY_SPAWNS,
  FOUNDRY_STATIC_OBSTACLES,
  FOUNDRY_SURFACES,
  FOUNDRY_TRUCK_COUNT,
  buildFoundryMidSurfaces,
  buildFoundrySkySurfaces,
  buildFoundryYardSurfaces,
  getFoundryColumnPlacements,
  queryFoundrySurface,
  resolveFoundrySolidCollisions,
  sampleFoundrySurfaceHeight,
  sampleFoundryTruck,
  FOUNDRY_CAR_PRESETS,
  FoundryCombo,
  FoundrySimulation,
  emptyFoundryInput,
} from './index';
import { CAR_ROSTER } from '../garage';

const STEP = 1 / 120;

test('arena chunk builders compose cleanly with traffic disabled for freestyle', () => {
  const yard = buildFoundryYardSurfaces();
  const mid = buildFoundryMidSurfaces();
  const sky = buildFoundrySkySurfaces();
  assert.equal(FOUNDRY_SURFACES.length, yard.length + mid.length + sky.length);
  assert.equal(FOUNDRY_RINGS.length, 2);
  assert.equal(FOUNDRY_PROPS.length, 15);
  assert.equal(FOUNDRY_LANE_COUNT, 5);
  assert.equal(FOUNDRY_TRUCK_COUNT, 0, "freestyle arena has no AI traffic");

  for (let i = 0; i < FOUNDRY_TRUCK_COUNT; i++) {
    const p0 = sampleFoundryTruck(i, 0);
    const p1 = sampleFoundryTruck(i, 2.5);
    assert.ok(Number.isFinite(p0.x) && Number.isFinite(p0.z) && Number.isFinite(p0.yaw));
    assert.notDeepEqual({ x: p0.x, z: p0.z }, { x: p1.x, z: p1.z });
  }
});

test('all 8 Garage roster cars have valid Skyline Foundry simulation presets', () => {
  assert.equal(CAR_ROSTER.length, 8);
  for (const spec of CAR_ROSTER) {
    const preset = FOUNDRY_CAR_PRESETS[spec.id];
    assert.ok(preset, `Missing Foundry preset for ${spec.id}`);
    assert.ok(preset.accel > 0 && preset.max > 0 && preset.turn > 0 && preset.grip > 0);
    assert.ok(preset.w > 1.5 && preset.l > 3.5 && preset.mass > 0.5);
  }
});

test('sector respawns ground on exact yard/mid/sky elevations and preserve total score', () => {
  const sim = new FoundrySimulation();
  sim.combo.add('ring', 250, 'BOOST RING');
  const savedScore = sim.combo.score;
  assert.ok(savedScore >= 250);

  for (const sector of ['yard', 'mid', 'sky'] as const) {
    sim.broken.add(0);
    sim.passed.add(0);
    sim.reset(sector);
    assert.equal(sim.sector, sector);
    assert.equal(sim.y, FOUNDRY_SPAWNS[sector].y);
    assert.equal(sim.grounded, 4);
    assert.equal(sim.boost, 100);
    assert.equal(sim.broken.size, 0);
    assert.equal(sim.passed.size, 0);
    assert.equal(sim.combo.chain, 0);
    assert.equal(sim.combo.timer, 0);
    assert.equal(sim.combo.score, savedScore, 'respawn must preserve total score');

    const surface = queryFoundrySurface(sim.x, sim.z, sim.y + 0.5);
    assert.ok(surface.surface);
    assert.ok(Math.abs(surface.h - sim.y) < 0.05);
  }
});

test('vehicle accelerates forward cleanly and settles smoothly with throttle released', () => {
  const sim = new FoundrySimulation();
  sim.car = 'stallion_500';
  sim.reset('yard');
  const gas = { ...emptyFoundryInput(), gas: true };
  for (let i = 0; i < 120; i++) {
    sim.step(STEP, gas);
  }
  assert.ok(sim.speed > 12, `expected forward speed > 12, got ${sim.speed}`);
  assert.ok(sim.z > FOUNDRY_SPAWNS.yard.z);
});

test('sky route kicker launches through boost rings toward elevated deck', () => {
  const sim = new FoundrySimulation();
  sim.car = 'apex_gt9';
  sim.reset('sky');
  const throttleBoost = { ...emptyFoundryInput(), gas: true, boost: true };
  let reachedAir = false;
  let maxAirPeak = 0;
  for (let i = 0; i < 120 * 4.5; i++) {
    sim.step(STEP, throttleBoost);
    if (sim.airborne) reachedAir = true;
    if (sim.airPeak > maxAirPeak) maxAirPeak = sim.airPeak;
  }
  assert.ok(reachedAir, 'car should launch airborne off the mega kicker');
  assert.ok(maxAirPeak > 55, `expected air peak > 55m, got ${maxAirPeak}`);
  assert.equal(sim.combo.rings, 2, 'car should thread both sky boost rings');
  assert.ok(sim.combo.landings >= 1, 'car should record a clean landing on the high deck/exit');
});

test('magnetic catch trough triggers recovery back to sky sector while preserving score', () => {
  const sim = new FoundrySimulation();
  sim.reset('sky');
  sim.combo.add('air', 200, 'AIR TIME');
  const savedScore = sim.combo.score;

  // Drop directly onto magnetic-trough surface (x=34, z=95, y=38)
  sim.x = 34;
  sim.z = 95;
  sim.y = 38;
  sim.vy = 0;
  sim.vx = 0;
  sim.vz = 0;
  sim.grounded = 4;

  sim.step(STEP, emptyFoundryInput());
  assert.ok(sim.recover > 0, 'magnetic catch trough should start recovery timer');

  for (let i = 0; i < 120; i++) {
    sim.step(STEP, emptyFoundryInput());
  }
  assert.equal(sim.sector, 'sky');
  assert.equal(sim.recover, 0);
  assert.equal(sim.y, FOUNDRY_SPAWNS.sky.y);
  assert.equal(sim.combo.score, savedScore);
});

test('combo scoring multiplier, event callback, counters, and timer expiry work deterministically', () => {
  const combo = new FoundryCombo();
  const events: Array<{ kind: string; points: number; label: string; multiplier: number; chain: number }> = [];
  combo.onEvent = (ev) => events.push(ev);

  combo.add('ring', 250, 'BOOST RING');
  combo.add('nearMiss', 100, 'NEAR MISS');
  combo.add('landing', 450, 'HIGH DECK ×3'); // chain=3 -> 1.5x multiplier

  assert.equal(combo.rings, 1);
  assert.equal(combo.near, 1);
  assert.equal(combo.landings, 1);
  assert.equal(combo.chain, 3);
  assert.equal(combo.multiplier, 1.5);
  assert.equal(events.length, 3);
  assert.equal(events[2].points, 675);
  assert.equal(combo.score, 250 + 100 + 675);

  const scoreBeforeExpiry = combo.score;
  combo.update(5.0);
  assert.equal(combo.timer, 0);
  assert.equal(combo.chain, 0);
  assert.equal(combo.multiplier, 1.0);
  assert.equal(combo.score, scoreBeforeExpiry, 'expiry must not erase earned score');
});

test('props, columns, seams, and traffic loops have zero misalignments or intersections', () => {
  // 1. All 15 props sit strictly on top of a matching surface
  for (const p of FOUNDRY_PROPS) {
    const q = queryFoundrySurface(p.x, p.z, p.y + 0.5);
    assert.ok(q.surface, `Prop ${p.id} at (${p.x},${p.z}) floats over void`);
    assert.ok(Math.abs(q.h - p.y) < 0.1, `Prop ${p.id} height mismatch: ${q.h} vs ${p.y}`);
  }

  // 2. No support column pierces through a lower elevated deck
  const cols = getFoundryColumnPlacements();
  for (const c of cols) {
    const topY = c.baseY + c.h;
    for (const s of FOUNDRY_SURFACES) {
      if (s.id === 'yard' || s.id === 'drop-runout') continue;
      const insideXZ = Math.abs(c.x - s.x) < s.w / 2 - 0.1 && Math.abs(c.z - s.z) < s.d / 2 - 0.1;
      if (insideXZ) {
        const deckY = sampleFoundrySurfaceHeight(s, c.x, c.z);
        assert.ok(
          !(deckY > c.baseY + 0.25 && deckY < topY - 0.25),
          `Column at (${c.x},${c.z}) [${c.baseY}..${topY}] pierces ${s.id} at y=${deckY}`
        );
      }
    }
  }

  // 3. Connected seams share identical edge elevations with zero gap
  const byId = Object.fromEntries(FOUNDRY_SURFACES.map((s) => [s.id, s]));
  const seams: Array<[string, string, number, number]> = [
    ['mid-access', 'mid-arrival', -58, -21],
    ['mid-arrival', 'catwalk-a', -58, -1],
    ['catwalk-b', 'sky-access', -58, 47],
    ['sky-access', 'sky-start', -58, 83],
    ['sky-start', 'runway', -48, 95],
    ['runway', 'mega-kicker', 12, 95],
    ['high-deck', 'high-deck-exit', 72, 95],
    ['high-deck-exit', 'drop-entry', 82, 95],
    ['drop-entry', 'drop-chute', 86, 95],
    ['drop-chute', 'drop-runout', 116, 95],
    ['mid-arrival', 'loop-join', -50, -11],
    ['loop-join', 'mid-loop-south', -44, -11],
    ['mid-loop-south', 'mid-loop-east', -17.5, -11],
    ['catwalk-b', 'mid-east', -50.5, 39],
    ['mid-east', 'mid-loop-east', -17.5, 39],
  ];
  for (const [aId, bId, x, z] of seams) {
    const ha = sampleFoundrySurfaceHeight(byId[aId], x, z);
    const hb = sampleFoundrySurfaceHeight(byId[bId], x, z);
    assert.ok(Math.abs(ha - hb) < 0.05, `Seam mismatch ${aId}<->${bId} at (${x},${z}): ${ha} vs ${hb}`);
  }

  // 4. Zero trucks intersect any ramp, bank, static obstacle, or column across full loop cycle
  const groundBlocks = FOUNDRY_SURFACES.filter(
    (s) =>
      s.id !== 'yard' &&
      s.id !== 'drop-runout' &&
      s.y - Math.abs(s.sx) * (s.w / 2) - Math.abs(s.sz) * (s.d / 2) < 3.5
  );
  for (let i = 0; i < FOUNDRY_TRUCK_COUNT; i++) {
    for (let t = 0; t < 120; t++) {
      const pose = sampleFoundryTruck(i, t * 0.5);
      const hw = 1.65;
      const hl = 4.6;
      for (const s of groundBlocks) {
        assert.ok(
          Math.abs(pose.x - s.x) >= s.w / 2 + hw || Math.abs(pose.z - s.z) >= s.d / 2 + hl,
          `Truck ${i} hit surface ${s.id} at (${pose.x.toFixed(1)},${pose.z.toFixed(1)})`
        );
      }
      for (const o of FOUNDRY_STATIC_OBSTACLES) {
        assert.ok(
          Math.abs(pose.x - o.x) >= o.halfW + hw || Math.abs(pose.z - o.z) >= o.halfD + hl,
          `Truck ${i} hit obstacle ${o.id}`
        );
      }
      for (const c of cols) {
        if (c.baseY > 3.5) continue;
        assert.ok(
          Math.abs(pose.x - c.x) >= 0.42 + hw || Math.abs(pose.z - c.z) >= 0.42 + hl,
          `Truck ${i} hit column at (${c.x},${c.z})`
        );
      }
    }
  }
});

test('solid collision push-out blocks walls/obstacles/banks while permitting smooth ramp climbs', () => {
  // Smooth entries & driving ON ramps must NOT trigger push-out
  assert.equal(resolveFoundrySolidCollisions(-58, 0.2, -89.5).hit, false);
  assert.equal(resolveFoundrySolidCollisions(-58, 6.0, -70).hit, false);
  assert.equal(resolveFoundrySolidCollisions(-58, 20.2, 46.5).hit, false);
  assert.equal(resolveFoundrySolidCollisions(116.5, 0.2, 95).hit, false);
  assert.equal(resolveFoundrySolidCollisions(-80.2, 0.2, -18).hit, false); // west-bowl low side

  // Side/back walls under ramps, banks and existing containers MUST block
  assert.equal(resolveFoundrySolidCollisions(-64.5, 0.5, -55).hit, true);  // mid-access side
  assert.equal(resolveFoundrySolidCollisions(-58, 2.0, -20.0).hit, true);  // mid-access back
  assert.equal(resolveFoundrySolidCollisions(-64.5, 20.5, 75).hit, true);  // sky-access side
  assert.equal(resolveFoundrySolidCollisions(101, 2.0, 86.2).hit, true);   // drop-chute side
  assert.equal(resolveFoundrySolidCollisions(-92.5, 0.5, -18).hit, true);  // west-bowl back wall
  assert.equal(resolveFoundrySolidCollisions(-16.5, 0.5, -64).hit, false); // removed arch footing
  assert.equal(resolveFoundrySolidCollisions(-112, 1.0, -114).hit, true);  // container
  assert.equal(resolveFoundrySolidCollisions(122, 1.0, 118).hit, false); // removed floodlight mast

  // Upper-tier high-deck column must NOT block cars driving on the yard floor below it
  assert.equal(resolveFoundrySolidCollisions(49, 0.2, 92.5).hit, false);
  // ...but MUST block cars at safe-apron elevation (y=45)
  assert.equal(resolveFoundrySolidCollisions(49, 45.2, 92.5).hit, true);
});

