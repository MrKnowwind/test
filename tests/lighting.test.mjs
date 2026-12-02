import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildFixtureLighting } from '../src/app/fixtureLighting.ts';
import { createWorldQueries } from '../src/world/worldQueries.ts';

test('fixture light is present on the open side of a room and blocked by a partition', () => {
  const room = new THREE.Group();
  const ceilingLamp = new THREE.PointLight(0xffdcba, 36, 6);
  ceilingLamp.position.set(0, 2.55, 0);
  room.add(ceilingLamp);
  const wall = { min: [.65, 0, -4], max: [.85, 3, 4] };
  const volume = buildFixtureLighting(room, createWorldQueries([wall]).blockedDistance);
  const { data, width, height } = volume.image;
  // Grid begins at (-6, -4.25, -6). Compare points equidistant from the lamp.
  const red = (x) => data[(x + width * (7 + height * 4)) * 4];
  assert.ok(red(3) > 0);
  assert.equal(red(5), 0);
  assert.equal(ceilingLamp.visible, false);
  volume.dispose();
});
