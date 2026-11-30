import type { MapInteraction, Vec3, WorldQueries } from '../contracts/demo.ts';

export function dropPlacement(world:WorldQueries, feet:Vec3, yaw:number, existing:readonly MapInteraction[]):Vec3|undefined {
  const [x,y,z]=feet;
  function supported(px:number,pz:number){
    const probe:Vec3=[px,y+.13,pz];
    const depth=world.blockedDistance(probe,[0,-1,0],256);
    if(depth===null)return;
    const floor=probe[1]-depth;
    const at:Vec3=[px,floor+.15,pz];
    if(!world.bodyClear?.([px,floor+.025,pz],.16,.40))return;
    if(existing.some(t=>Math.abs(t.position[1]-at[1])<.45&&Math.hypot(t.position[0]-px,t.position[2]-pz)<.40))return;
    return at;
  }
  for(const radius of [.8,1.25,1.55])for(const offset of [0,-.42,.42,-.85,.85,-1.4,1.4,Math.PI]){
    const angle=yaw+offset,dx=-Math.sin(angle),dz=-Math.cos(angle);
    const clearance=world.blockedDistance([x,y+.30,z],[dx,0,dz],radius);
    if(clearance!==null)continue;
    const at=supported(x+dx*radius,z+dz*radius);
    if(at)return at;
  }
  return supported(x,z);
}
