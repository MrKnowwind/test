import type { MapInteraction, Vec3 } from '../contracts/demo.ts';
import type { ItemId, Tag } from '../raid/catalog.ts';
import { caseLabels, type CaseKind, type Risk } from '../raid/loot.ts';
import type { Solid } from './worldQueries.ts';

export type FixtureCase = Extract<MapInteraction, { kind: 'loot' }> & {
  fixture: Vec3;
  search: { kind: CaseKind; tags: readonly Tag[]; risk: Risk };
  yaw: number;
};

// Width, height and depth in metres, matching the closed models and collision.
export const fixtureSizes: Record<CaseKind, Vec3> = {
  tin:[.72,.42,.46], medical:[.86,1.71,.49], tool:[.92,.83,.52],
  drawers:[.88,.83,.53], crate:[1.05,.57,.68], locker:[.87,1.90,.60],
  cold:[.86,1.68,.59], panel:[.83,1.38,.53], files:[.86,1.37,.54],
  cage:[1.15,.98,.72], carrier:[.81,1.18,.55], duffel:[.69,.38,.42],
  safe:[.72,1.04,.56], cabinet:[.98,1.92,.60], bin:[.82,.65,.55], aid:[.94,1.83,.45],
};

export function fixtureCase(id:string, kind:CaseKind, item:ItemId, tags:readonly Tag[],
  base:Vec3, yaw:number, risk:Risk='district', label=caseLabels[kind]): FixtureCase {
  const [,height,depth]=fixtureSizes[kind];
  const front=depth/2+.04;
  return {id,label,kind:'loot',item,quantity:1,fixture:base,yaw,search:{kind,tags,risk},
    position:[base[0]+Math.sin(yaw)*front,base[1]+Math.min(1.33,height*.64),base[2]+Math.cos(yaw)*front]};
}

export function caseFixtureSolid({fixture:[x,y,z],search,yaw,id}:FixtureCase): Solid {
  const [width,height,depth]=fixtureSizes[search.kind];
  const alongZ=Math.abs(Math.sin(yaw))>.5;
  const halfX=(alongZ?depth:width)/2, halfZ=(alongZ?width:depth)/2;
  return { min:[x-halfX,y,z-halfZ], max:[x+halfX,y+height,z+halfZ], fixtureId:id };
}

export function isFixtureCase(target:MapInteraction):target is FixtureCase {
  return target.kind==='loot'&&target.fixture!==undefined;
}
