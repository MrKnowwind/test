import type { MapInteraction, Vec3, WorldQueries } from '../contracts/demo.ts';

export type GroundLoot = Extract<MapInteraction, {kind:'loose'}>;
export const nearbyHoldSeconds = .40;

export function nearbyLoot(world:WorldQueries, targets:readonly MapInteraction[], consumed:ReadonlySet<string>,
  eye:Vec3, anchor:GroundLoot):GroundLoot[] {
  return targets.filter((target):target is GroundLoot=>{
    if(target.kind!=='loose'||consumed.has(target.id))return false;
    const [x,y,z]=target.position;
    if(Math.abs(y-anchor.position[1])>.55||Math.hypot(x-anchor.position[0],z-anchor.position[2])>1.45)return false;
    const dx=x-eye[0],dy=y-eye[1],dz=z-eye[2],distance=Math.hypot(dx,dy,dz);
    return distance>.01&&distance<=3&&world.blockedDistance(eye,[dx/distance,dy/distance,dz/distance],Math.max(0,distance-.24))===null;
  });
}
