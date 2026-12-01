import { Vector3, type Group, type Material } from 'three';
import type { Vec3 } from '../contracts/demo.ts';
import { box, strut } from './detail/geometry.ts';
import { enamel, finish, type Materials } from './detail/materialLibrary.ts';
import { landBounds } from './landPlan.ts';
import { roads } from './roads.ts';

type SolidBox = (at: Vec3, size: Vec3, material: Material, bevel?: number) => void;
const x = 2;
const beamY = 11;
const capY = 10.42;
const cyan = finish(0x319cae, 'metal');

function guideway(root: Group, m: Materials, from: number, to: number, solid: SolidBox) {
  const bays = Math.ceil((to - from) / 24);
  for (let i = 0; i < bays; i++) {
    const length = (to - from) / bays;
    const z = from + (i + .5) * length;
    for (const track of [x - 1.9, x + 1.9]) {
      solid([track, beamY, z], [.78, .65, length], m.steel);
      box(root, m.zinc, .095, .032, length, track, beamY + .34, z);
      box(root, cyan, .032, .10, length, track + .395, beamY + .12, z);
    }
  }
  for (let z = Math.ceil(from / 4) * 4; z < to; z += 4)
    box(root, m.zinc, 3.75, .18, .42, x, 10.86, z);
}

function pier(root: Group, m: Materials, z: number, base: number, solid: SolidBox) {
  solid([x, base + .36, z], [3.4, .72, 2.8], m.steel, .18);
  solid([x, (base + .35 + capY) / 2, z], [1.35, capY - base - .35, 1.6], m.ceramic, .16);
  for (const side of [-1, 1])
    strut(root, cyan, new Vector3(x + side * .45, Math.max(7.8, base + .5), z),
      new Vector3(x + side * 2.1, 10.3, z), .62, 1.15);
  solid([x, capY, z], [5.2, .52, 1.9], m.steel, .13);
}

export function addRailGuideway(root: Group, m: Materials, solid: SolidBox) {
  guideway(root, m, landBounds.minZ, landBounds.maxZ, solid);
  // Longer spans carry the guideway over streets and roofs without putting piers in doors or roads.
  for (const z of [-210, -172, -130, -110, -69, -50, -30, -2, 32, 51, 74, 120, 143, 174]) {
    if (roads.some(road => road.x1 < x + 1.7 && road.x2 > x - 1.7 &&
      road.z1 < z + 1.4 && road.z2 > z - 1.4)) continue;
    pier(root, m, z, 0, solid);
  }

  const glazing = enamel(0x25445d);
  const accent = enamel(0xf17b60);
  for (const z of [108, 119, 130, 141]) {
    const cab = z === 108 ? -1 : z === 141 ? 1 : 0;
    solid([x, 11.65, z], [4.6, .65, 10.6], m.steel, .2);
    solid([x, 13.04, z - cab * .55], [4.7, 2.34, cab ? 9.5 : 10.7], m.ceramic, .36);
    box(root, accent, 4.52, .25, cab ? 9.05 : 10.48, x, 14.18, z - cab * .60, .10);
    for (const side of [-1, 1]) {
      for (const dz of [-3.4, -1.7, 0, 1.7, 3.4])
        box(root, glazing, .06, .72, 1.36, x + side * 2.35, 13.27, z + dz - cab * .46, .024);
      box(root, accent, .07, .15, cab ? 9.0 : 10.28, x + side * 2.34, 12.57, z - cab * .6, .018);
    }
    if (cab) {
      box(root, m.ceramic, 4.34, 1.87, 2.62, x, 12.8, z + cab * 4.04, .48);
      box(root, glazing, 3.89, .64, .35, x, 13.15, z + cab * 5.18, .12);
      for (const side of [-1, 1])
        box(root, cyan, .39, .15, .16, x + side * 1.46, 12.51, z + cab * 5.27, .06);
    } else {
      box(root, m.rubber, 3.4, 1.95, .34, x, 12.98, z + 5.5, .06);
    }
  }
}

export function addOuterRail(root: Group, m: Materials, terrainY: (x: number, z: number) => number | undefined) {
  const decorative: SolidBox = ([x, y, z], [w, h, d], material, bevel) => {
    box(root, material, w, h, d, x, y, z, bevel);
  };
  guideway(root, m, -333, landBounds.minZ, decorative);
  guideway(root, m, landBounds.maxZ, 281, decorative);
  for (const z of [-289, -267, -245, -224, 196, 219, 241]) {
    const y = terrainY(x, z);
    if (y !== undefined && y < capY - 1) pier(root, m, z, y - .15, decorative);
  }
  // Recessed tunnel mouths cover the places where the continuous rails enter the hills.
  for (const [z, intoHill] of [[-298, -1], [249, 1]]) {
    const y = terrainY(x, z) ?? 0;
    const roofY = 15.6;
    for (const side of [-1, 1]) {
      box(root, m.concrete, 1.05, roofY - y, 9, x + side * 3.8, (roofY + y) / 2, z + intoHill * 3.6, .16);
      box(root, m.zinc, .28, roofY - 10.25, .28, x + side * 3.29, (roofY + 10.25) / 2, z - intoHill * .82, .055);
    }
    box(root, m.concrete, 8.65, .75, 9, x, roofY, z + intoHill * 3.6, .15);
    box(root, m.steel, 7.56, .38, .28, x, roofY - .40, z - intoHill * .82, .075);
    box(root, m.rubber, 6.52, 4.9, .38, x, 12.91, z + intoHill * 6.6);
  }
}
