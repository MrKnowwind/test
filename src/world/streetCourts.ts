import * as THREE from 'three';
import type { Vec3 } from '../contracts/demo.ts';
import { box, cylinder, mesh, strut } from './detail/geometry.ts';
import { enamel, emissive, finish, type Materials } from './detail/materialLibrary.ts';
import { roads, footpaths } from './roads.ts';
import { createWorldQueries, type Solid } from './worldQueries.ts';

// Surveyed spaces beside the arterials and between shop streets. Each occupies at most 10 × 8 metres.
const courts = [
  [10,144],[-50,143],[-102,140],[-138,110],[-93,85],[-54,85],[-7,105],[71,114],[79,85],
  [111,105],[157,105],[189,110],[-92,42],[-92,-32],[-97,-107],[-91,-150],[-44,-122],[-27,-31],
  [4,-51],[51,-68],[122,-110],[146,-110],[187,-119],[198,-42],[163,35],[138,46],[72,47],
  [9,43],
] as const;
type Builder=(at:Vec3,size:Vec3,material:THREE.Material,bevel?:number)=>THREE.Mesh;
const lanes = [...roads,...footpaths];

function waitingShelterYaw(x:number,z:number) {
  let best=Infinity,yaw=0;
  for(const lane of lanes){
    const dx=THREE.MathUtils.clamp(x,lane.x1,lane.x2)-x;
    const dz=THREE.MathUtils.clamp(z,lane.z1,lane.z2)-z;
    const distance=dx*dx+dz*dz;
    if(distance>=best)continue;
    best=distance;
    yaw=Math.abs(dx)>Math.abs(dz)?Math.sign(dx)*Math.PI/2:dz<0?Math.PI:0;
  }
  return yaw;
}

export function buildStreetCourts(root:THREE.Group,m:Materials,solid:Builder,solids:Solid[],reserved:readonly Vec3[]){
  const mint=enamel(0x4ea9a1),blue=enamel(0x657ca6),leaf=enamel(0x458e79),tip=enamel(0x8cc194);
  const lamp=emissive(0xbcfff1,.45), canopy=new THREE.IcosahedronGeometry(1,1);
  const windings=finish(0x343b40,'rubber'), spoolWood=finish(0xa68259,'wood');
  const ring=new THREE.RingGeometry(.30,1,32);
  function beam(a:Vec3,b:Vec3,w:number,mat:THREE.Material){strut(root,mat,new THREE.Vector3(...a),new THREE.Vector3(...b),w,w);}
  const placed: [number,number][] = [];
  const world = createWorldQueries(solids);
  const shifts = [[0,0],[0,4],[0,-4],[5,0],[-5,0],[5,5],[-5,5],[5,-5],[-5,-5],[0,9],[0,-9],[10,0],[-10,0]];
  courts.forEach(([cx,cz],i)=>{
    const site = shifts.map(([dx,dz])=>[cx+dx,cz+dz] as const).find(([x,z])=>{
      if (lanes.some(lane=>x+5>lane.x1&&x-5<lane.x2&&z+4>lane.z1&&z-4<lane.z2) ||
          placed.some(([px,pz])=>Math.abs(px-x)<10&&Math.abs(pz-z)<8) ||
          reserved.some(([rx,ry,rz])=>ry<3&&Math.abs(rx-x)<5.7&&Math.abs(rz-z)<4.7)) return false;
      for (const dx of [-4.6,-2.3,0,2.3,4.6]) for (const dz of [-3.65,0,3.65]) {
        const point: Vec3 = [x+dx,0,z+dz];
        const floor = world.groundHeight?.([point[0],.25,point[2]],.1);
        if (floor == null || Math.abs(floor)>.04 || !world.bodyClear?.(point,.32,3.6)) return false;
      }
      return true;
    });
    if (!site) return;
    const [x,z]=site;
    placed.push([x,z]);
    const flip=i%2?1:-1, type=i%3;
    box(root,m.concrete,9.8,.035,7.8,x,.024,z);
    if(type!==0) for(const dx of [-3.9,3.9])box(root,m.safety,.15,.016,2.15,x+dx,.054,z+2.36);
    if(type===0){
      // Seat backs and the timetable always leave the street-facing apron open.
      const shelter=new THREE.Group();
      const yaw=waitingShelterYaw(x,z), cs=Math.round(Math.cos(yaw)), sn=Math.round(Math.sin(yaw));
      shelter.name='street-waiting-shelter';
      shelter.position.set(x,0,z);shelter.rotation.y=yaw;root.add(shelter);
      const part=(mat:THREE.Material,w:number,h:number,d:number,lx:number,ly:number,lz:number,bevel=0)=>
        box(shelter,mat,w,h,d,lx,ly,lz,bevel);
      const structure=(lx:number,ly:number,lz:number,w:number,h:number,d:number,mat:THREE.Material,bevel=0)=>
        solid([x+lx*cs+lz*sn,ly,z-lx*sn+lz*cs],cs===0?[d,h,w]:[w,h,d],mat,bevel);
      for(const dx of [-3.48,3.48])part(m.safety,.11,.016,1.46,dx,.054,2.5);
      for(const dx of [-3.45,3.45]){
        structure(dx,1.65,-1.14,.22,3.30,.25,m.steel);
        part(m.zinc,.34,.09,.38,dx,.083,-1.14,.012);
        strut(shelter,mint,new THREE.Vector3(dx,2.65,-1.14),new THREE.Vector3(dx,3.39,.70),.17);
      }
      for(const side of [-1,1]){
        const roof=part(side>0?mint:m.ceramic,7.65,.16,1.68,0,3.43,side*.80-.33);
        roof.rotation.x=side*.13;
      }
      part(lamp,6.5,.075,.12,0,3.32,-.35);
      const fixture = new THREE.PointLight(0xd8eee5, 21, 6.2, 2);
      fixture.position.set(0,3.17,-.35);shelter.add(fixture);
      for(const dx of [-1.73,1.73]){
        for(const side of [-1,1])structure(dx+side*.86,.236,-.74,.13,.472,.62,m.steel,.017);
        structure(dx,.514,-.74,2.20,.104,.71,m.timber,.028);
        structure(dx,.82,-1.01,2.20,.52,.105,mint,.027);
        for(const side of [-1,1])part(m.zinc,.032,.34,.031,dx+side*.88,.68,-1.10,.008);
      }
      structure(3.28,1.39,.78,.86,2.78,.38,blue,.06);
      part(m.rubber,.73,1.58,.05,3.28,1.61,1.0);
      for(let row=0;row<4;row++)part(row===0?lamp:m.zinc,.52-row*.065,.052,.05,3.24,2.13-row*.22,1.035);
    }else if(type===1){
      // Cable drums on a low carrier; cheek plates, hub bores, a yoke and two guard bollards.
      const cart=x+flip*.85;
      solid([cart,.43,z],[5.3,.53,2.2],blue,.12);
      for(const dx of [-1.91,1.91])solid([cart+dx,.11,z],[.24,.22,2.01],m.steel,.032);
      for(const dz of [-.94,.94])box(root,m.zinc,4.96,.068,.082,cart,.711,z+dz,.012);
      for(const dx of [-1.68,1.68]){
        const drumX=cart+dx*.8, r=dx<0?1.12:.94;
        const axisY=.695+r;
        solid([drumX,.99,z],[r*1.55,.80,1.06],m.rubber,.06).visible=false;
        for(const edge of [-1,1]) for(const side of [-1,1]) {
          const chock=box(root,m.steel,r*.47,.17,.26,drumX+edge*r*.50,.778,z+side*.55,.024);
          chock.rotation.z=edge*.27;
          box(root,m.rubber,r*.52,.062,.30,drumX+edge*r*.50,.726,z+side*.55,.012);
        }
        const core=cylinder(root,windings,r*.73,1.20,drumX,axisY,z,26);core.rotation.x=Math.PI/2;
        for(let loop=0;loop<14;loop++){
          const winding=cylinder(root,windings,r*(.75+(loop%3)*.006),.069,drumX,axisY,z-.53+loop*.082,26);
          winding.rotation.x=Math.PI/2;
        }
        for(const side of [-1,1]){
          const faceZ=z+side*.659;
          const rim=mesh(root,ring,spoolWood,drumX,axisY,faceZ);rim.scale.setScalar(r);
          if(side<0)rim.rotation.y=Math.PI;
          const backing=cylinder(root,m.steel,r*.985,.058,drumX,axisY,z+side*.625,32);
          backing.rotation.x=Math.PI/2;
          for(let bolt=0;bolt<6;bolt++){
            const theta=bolt*Math.PI/3;
            const pin=cylinder(root,m.zinc,.037,.024,drumX+Math.cos(theta)*r*.44,
              axisY+Math.sin(theta)*r*.44,faceZ+side*.012,6);
            pin.rotation.x=Math.PI/2;
          }
          box(root,m.safety,r*.24,.095,.017,drumX,axisY-r*.67,faceZ+side*.009,.01);
        }
      }
      for(const dx of [-3.8,3.8])solid([x+dx,.50,z+2.15],[.39,1,.39],m.safety,.08);
    }else{
      // Two offset wind-shaped crowns cast distinct silhouettes against the industrial street wall.
      for(const [dx,dz,h] of [[-2.1,-.9,3.8],[2.38,.74,3.05]]){
        const tx=x+dx*flip,tz=z+dz;
        solid([tx,.36,tz],[2.55,.72,2.23],m.ceramic,.14);
        box(root,m.steel,2.30,.055,2.01,tx,.74,tz);
        solid([tx,(h+.72)/2,tz],[.27,h-.72,.28],m.timber,.08);
        for(const [bx,by,bz,r] of [[-.57,-.18,.15,.99],[.50,.22,-.17,1.10],[.04,.77,.05,.85]]){
          beam([tx,h-.94,tz],[tx+bx,h+by,tz+bz],.14,m.timber);
          const crown=mesh(root,canopy,by>.5?tip:leaf,tx+bx,h+by,tz+bz);crown.scale.set(r*1.21,r*.81,r);
        }
      }
      solid([x,.26,z+2.31],[2.9,.52,.73],m.steel,.07);
      box(root,m.timber,3.05,.11,.79,x,.55,z+2.31,.035);
    }
  });
  return placed;
}
