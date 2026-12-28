import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FOUNDRY_CROSSOVER,
  FOUNDRY_DRIFT_EVENTS,
  FOUNDRY_FACILITY_HALF_X,
  FOUNDRY_FACILITY_HALF_Z,
  FOUNDRY_SKIDPAD,
  FoundryDriftParkLayout,
  getFoundryDriftEvent,
} from './layout.ts';

test('Foundry Drift Park exposes all 4 connected sections, north link, and 76m skidpad', () => {
  const layout = new FoundryDriftParkLayout();
  assert.ok(layout.outerCircuit.length >= 200);
  assert.ok(layout.figureEight.length >= 120);
  assert.ok(layout.sBend.length >= 100);
  assert.ok(layout.northConnector.length >= 80);
  assert.equal(FOUNDRY_SKIDPAD.outerRadius * 2, 76);

  const minimap = layout.getMinimapPaths();
  assert.equal(minimap.length, 5);
  for (const path of minimap) {
    assert.ok(path.length >= 20);
  }
});

test('Foundry Drift Park surface query recognizes asphalt across every section and crossover', () => {
  const layout = new FoundryDriftParkLayout();

  // Outer circuit start/finish
  const sf = layout.getRespawnPose('outer');
  assert.equal(layout.querySurface(sf.x, sf.z).inScoringZone, true);

  // Figure-eight crossover
  const cross = layout.querySurface(FOUNDRY_CROSSOVER.x, FOUNDRY_CROSSOVER.z);
  assert.equal(cross.onAsphalt, true);
  assert.equal(cross.inScoringZone, true);

  // S-bend middle
  const sbMid = layout.sBend[Math.floor(layout.sBend.length / 2)];
  assert.equal(layout.querySurface(sbMid.x, sbMid.z).inScoringZone, true);

  // Skidpad interior is driveable asphalt; dead center (<5m) blocks stationary donut farming while active ring scores
  assert.equal(layout.querySurface(FOUNDRY_SKIDPAD.cx, FOUNDRY_SKIDPAD.cz).onAsphalt, true);
  assert.equal(layout.querySurface(FOUNDRY_SKIDPAD.cx, FOUNDRY_SKIDPAD.cz).inScoringZone, false);
  assert.equal(layout.querySurface(FOUNDRY_SKIDPAD.cx + 14, FOUNDRY_SKIDPAD.cz).inScoringZone, true);
  assert.equal(layout.querySurface(FOUNDRY_SKIDPAD.cx + 28, FOUNDRY_SKIDPAD.cz).inScoringZone, true);

  // North connector midpoint
  const connMid = layout.northConnector[Math.floor(layout.northConnector.length / 2)];
  assert.equal(layout.querySurface(connMid.x, connMid.z).inScoringZone, true);
});

test('All respawn poses sit on scoring asphalt and clear of barriers', () => {
  const layout = new FoundryDriftParkLayout();
  assert.ok(layout.respawnPoints.length >= 5);
  for (const pose of layout.respawnPoints) {
    const q = layout.querySurface(pose.x, pose.z);
    assert.equal(q.onAsphalt, true, `Respawn ${pose.section} should be on asphalt`);
    assert.equal(q.inScoringZone, true, `Respawn ${pose.section} should be in scoring zone`);
    const col = layout.resolveBarrierCollision(pose.x, pose.z, 1.5);
    assert.equal(col.hit, false, `Respawn ${pose.section} must be clear of barriers`);
  }
});

test('Skidpad west gate is unobstructed and outer facility perimeter prevents escape', () => {
  const layout = new FoundryDriftParkLayout();
  // West gate into the skidpad should allow entering cleanly without hitting a barrier
  const gateX = FOUNDRY_SKIDPAD.cx - FOUNDRY_SKIDPAD.outerRadius;
  const gateZ = FOUNDRY_SKIDPAD.cz;
  const gateCheck = layout.resolveBarrierCollision(gateX, gateZ, 1.35);
  assert.equal(gateCheck.hit, false, 'Skidpad west gate must remain open for transitions');

  // Outside the facility perimeter must clamp inside
  const outsideX = layout.resolveBarrierCollision(FOUNDRY_FACILITY_HALF_X + 25, 0, 1.35);
  assert.equal(outsideX.hit, true);
  assert.ok(outsideX.x <= FOUNDRY_FACILITY_HALF_X - 4);

  const outsideZ = layout.resolveBarrierCollision(0, -(FOUNDRY_FACILITY_HALF_Z + 25), 1.35);
  assert.equal(outsideZ.hit, true);
  assert.ok(outsideZ.z >= -(FOUNDRY_FACILITY_HALF_Z - 4));
});

test('All 6 Foundry Drift Park events exist and Free Practice has no timer', () => {
  const ids = FOUNDRY_DRIFT_EVENTS.map((e) => e.id);
  assert.deepEqual(ids, [
    'drift_school',
    'skidpad_master',
    'figure_eight',
    'technical_transition',
    'foundry_grand_prix',
    'free_practice',
  ]);
  const fp = getFoundryDriftEvent('free_practice');
  assert.equal(fp.durationMs, 0);
  const gp = getFoundryDriftEvent('foundry_grand_prix');
  assert.equal(gp.durationMs, 90_000);
});

test('Facility warehouses sit strictly outside active asphalt driving lanes', () => {
  const layout = new FoundryDriftParkLayout();
  assert.ok(layout.buildings.length >= 6);
  for (const b of layout.buildings) {
    const q = layout.querySurface(b.x, b.z);
    assert.equal(q.inScoringZone, false, `Building at (${b.x}, ${b.z}) must not overlap driving lanes`);
  }
});
