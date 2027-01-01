import assert from 'node:assert/strict';
import test from 'node:test';
import { createGtBodyGeometry, gtWheelArchHeight } from './gtBody';

test('GT body is finite, symmetric, correctly scaled, and under 7k triangles', () => {
  const geometry = createGtBodyGeometry();
  const pos = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const index = geometry.getIndex()!;
  assert.ok(index.count / 3 < 7000);
  for (let i=0;i<pos.count;i++) {
    for (const v of [pos.getX(i),pos.getY(i),pos.getZ(i),normal.getX(i),normal.getY(i),normal.getZ(i)]) assert.ok(Number.isFinite(v));
  }
  for(let i=0;i<index.count;i++) assert.ok(index.getX(i) >= 0 && index.getX(i) < pos.count);
  const box=geometry.boundingBox!;
  assert.ok(box.max.x > 1.03 && box.max.x < 1.2);
  assert.ok(Math.abs(box.min.x+box.max.x) < .001);
  assert.ok(box.max.z-box.min.z > 4.4 && box.max.z-box.min.z < 4.7);
  assert.ok(box.min.y > .10 && box.max.y < 1.05);
  geometry.dispose();
});

test('arch relief matches front/rear wheel locations and leaves the door sill solid', () => {
  assert.ok(gtWheelArchHeight(1.34) > .8);
  assert.ok(gtWheelArchHeight(-1.30) > .85);
  assert.equal(gtWheelArchHeight(0), 0);
  assert.equal(gtWheelArchHeight(2.29), 0);
});
