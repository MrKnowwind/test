import * as THREE from 'three';
import type { Vec3 } from '../contracts/demo.ts';
import { box, cylinder } from './detail/geometry.ts';
import { emissive, enamel, finish, type Materials } from './detail/materialLibrary.ts';
import { contactShade } from './detail/contactShade.ts';
import { fixtureCase, type FixtureCase } from './caseFixtures.ts';
import {
  marketAprons, marketShops, parkingKiosk, parkingNorth, parkingPad, parkingSouth,
  pharmacy, pharmacyNorth, pharmacyPad, pharmacySouth,
} from './marketPlan.ts';

type Builder=(at:Vec3,size:Vec3,material:THREE.Material,bevel?:number)=>THREE.Mesh;
type Footprint={minX:number;maxX:number;minZ:number;maxZ:number};

export function buildMarketDistrict(root:THREE.Group,m:Materials,solid:Builder,searchable:FixtureCase[]) {
  const cream=finish(0xdfd7c1,'plaster'), blue=finish(0x527e9e,'metal'), orange=enamel(0xc78056);
  const green=finish(0x578678,'metal'), orchid=finish(0x807598,'metal'), glass=enamel(0x456677);
  const mint=emissive(0xc0ffe7,.6), amber=emissive(0xffdfa1,.52);
  const counterTop=finish(0xb0bdaf,'concrete');
  const storefrontPane=new THREE.MeshStandardMaterial({
    color:0xadd3d4,transparent:true,opacity:.26,depthWrite:false,roughness:.25,
  });

  function wallZ(z:number,x1:number,x2:number,y:number,h:number,mat:THREE.Material) {
    solid([(x1+x2)/2,y+h/2,z],[x2-x1,h,.24],mat,.022);
  }
  function wallX(x:number,z1:number,z2:number,y:number,h:number,mat:THREE.Material) {
    solid([x,y+h/2,(z1+z2)/2],[.24,h,z2-z1],mat,.022);
  }
  function doorZ(z:number,x1:number,x2:number,y:number,h:number,x:number,w:number,mat:THREE.Material) {
    wallZ(z,x1,x-w/2,y,h,mat);
    wallZ(z,x+w/2,x2,y,h,mat);
    wallZ(z,x-w/2,x+w/2,y+2.45,h-2.45,mat);
    for(const side of [-1,1])box(root,m.zinc,.14,2.45,.32,x+side*w/2,y+1.225,z);
  }
  function counter(x:number,y:number,z:number,w:number,d:number,tint:THREE.Material) {
    solid([x,y+.515,z],[w,1.03,d],tint,.055);
    box(root,counterTop,w+.085,.065,d+.075,x,y+1.018,z,.03);
  }
  function light(x:number,y:number,z:number,color:number) {
    box(root,color===0xffd6a3?amber:mint,2.15,.075,.23,x,y,z,.025);
    const bulb=new THREE.PointLight(color,39,9,2);
    bulb.position.set(x,y-.15,z);root.add(bulb);
  }
  const foodPacket=enamel(0xccad70);
  function stock(x:number,y:number,z:number,mat:THREE.Material,width=.32) {
    box(root,mat,width,.268,.33,x,y+.134,z,.017);
    for(const h of [.025,.249]) box(root,m.rubber,width-.018,.022,.014,x,y+h,z+.164,.005);
    box(root,cream,width*.58,.070,.009,x,y+.16,z+.168,.006);
    for(let n=0;n<5;n++)box(root,m.steel,.009+(n%2)*.004,.033,.008,x+(n-2)*.023,y+.156,z+.174,.002);
    box(root,mat,width-.032,.026,.308,x,y+.272,z,.010);
  }
  const sidewalk=enamel(0xb6b39c);
  for(const {minX,maxX,minZ,maxZ} of marketAprons)
    box(root,sidewalk,maxX-minX,.035,maxZ-minZ,(minX+maxX)/2,.019,(minZ+maxZ)/2);
  for(const [i,shop] of marketShops.entries()){
    const {minX,maxX,minZ,maxZ,entryX}=shop, tint=[green,blue,orange][i], h=[3.65,4.35,3.40][i];
    const width=maxX-minX, depth=maxZ-minZ, x=(minX+maxX)/2,z=(minZ+maxZ)/2;
    wallX(minX,minZ,maxZ,0,h,cream);
    // Setbacks also need their own walls where adjacent shops have different depths.
    const neighbor=marketShops[i+1];
    if(neighbor){
      wallX(maxX,minZ,neighbor.minZ,0,h,cream);
      if(neighbor.maxZ<maxZ)wallX(maxX,neighbor.maxZ,maxZ,0,h,cream);
    }
    if(i===2)wallX(maxX,minZ,maxZ,0,h,cream);
    wallZ(minZ,minX,maxX,0,h,cream);
    const entryEdges=[entryX-1.2,entryX+1.2];
    wallZ(maxZ,entryEdges[0],entryEdges[1],2.45,h-2.45,tint);
    for(const edge of entryEdges)box(root,m.zinc,.14,2.45,.32,edge,1.225,maxZ);
    for(const [a,c] of [[minX,entryEdges[0]],[entryEdges[1],maxX]]){
      const px=(a+c)/2,w=c-a-.40;
      wallZ(maxZ,a,c,0,1.06,tint);
      wallZ(maxZ,a,c,2.12,h-2.12,tint);
      wallZ(maxZ,a,px-w/2,1.06,1.06,tint);
      wallZ(maxZ,px+w/2,c,1.06,1.06,tint);
      solid([px,1.59,maxZ],[w,1.06,.038],storefrontPane).castShadow=false;
      for (const edge of [-1,1]){
        box(root,m.zinc,.058,1.078,.20,px+edge*(w/2-.019),1.59,maxZ,.011);
        box(root,m.zinc,w,.066,.20,px,1.59+edge*.511,maxZ,.011);
      }
      box(root,cream,w+.105,.079,.32,px,1.071,maxZ+.046,.013);
    }
    const roof=box(root,i===1?m.steel:tint,width+.32,.23,depth+.4,x,h+.1,z,.05);
    roof.rotation.x=i===1?.045:0;
    solid([x,h+.012,z],[width-.14,.12,depth-.14],cream,.010);
    const canopyDepth=i===2?2.65:1.78, tilt=i===2?.13:0;
    const projectedHalfDepth=(canopyDepth*Math.cos(tilt)+.18*Math.sin(tilt))/2;
    // Fasten to the exterior wall face. The previous back face could coincide with the room-side wall.
    const awning=box(root,tint,width+.32,.18,canopyDepth,x,h-.54,maxZ+.08+projectedHalfDepth,.05);
    awning.rotation.x=tilt;
    box(root,i===2?amber:mint,width-.8,.055,.19,x,h-.68,maxZ+.42);
    box(root,i===1?m.concrete:sidewalk,width-.3,.025,depth-.3,x,.015,z);
    light(x,h-.22,z,i===2?0xffd6a3:0xb7e7f8);
  }
  // Grocery, hardware and kitchen use different fixtures and keep a direct route to their cases.
  counter(-75.3,0,111,1.65,1.57,green);
  for(const z of [107.65,109.2]){
    solid([-72.05,.88,z],[.96,1.76,1.23],blue,.055);
    box(root,glass,.07,1.47,1.01,-72.58,.94,z,.035);
  }
  for(const z of [112.6,114.1])counter(-72.15,0,z,1.10,1.00,cream);
  for(const [x,z] of [[-72.34,112.74],[-71.96,112.54],[-72.37,113.93],[-71.96,114.18]])
    stock(x,1.05,z,z>113?foodPacket:green);
  solid([-75.78,.78,106.15],[1.46,1.56,.62],m.steel,.045);
  for (const y of [.40,.84,1.28]) {
    box(root,green,1.37,.07,.42,-75.78,y,106.62,.018);
    for (const x of [-76.22,-75.80,-75.38]) stock(x,y+.035,106.64,y<.8?orange:foodPacket);
  }
  counter(-69.25,0,113.7,1.75,1.65,blue);
  solid([-65.05,1.04,110.1],[1.06,2.08,3.19],m.steel,.04);
  for(const h of [.52,1.04,1.56]){
    box(root,blue,.38,.096,3.02,-65.72,h,110.1);
    for(let i=0;i<4;i++)box(root,cream,.20,.23,.40,-65.72,h+.163,109+i*.72,.04);
  }
  solid([-68.2,1.13,106.42],[4.78,2.25,.48],green,.025);
  for(let i=0;i<6;i++)box(root,m.zinc,.24,.65+(i%2)*.14,.09,-70.1+i*.75,1.43,106.73,.02);
  for (const x of [-69.95,-69.34,-68.73]) {
    box(root,blue,.48,.29,.41,x,.145,107.08,.047);
    box(root,cream,.27,.086,.019,x,.18,107.30,.012);
  }
  box(root,m.rubber,.47,.038,.46,-69.64,1.069,113.33,.023);
  box(root,m.zinc,.31,.06,.16,-69.64,1.112,113.31,.015);
  counter(-58.55,0,112.7,1.76,1.43,orange);
  counter(-61,0,108.55,4.75,1.22,green);
  for(const x of [-62,-61,-60])cylinder(root,m.rubber,.22,.047,x,1.075,108.6,16);
  for(const x of [-61.9,-58.55]){
    solid([x,.39,114.95],[.46,.78,.44],orange,.09);
    box(root,cream,.61,.085,.58,x,.8,114.95,.12);
  }
  for (const [x,z] of [[-61.85,108.22],[-61.55,108.31],[-59.1,112.62]]) {
    cylinder(root,cream,.094,.19,x,1.14,z,12);
    cylinder(root,orange,.099,.046,x,1.25,z,12);
  }
  for (const x of [-61.49,-58.81]) {
    box(root,m.timber,1.56,.13,.38,x,.30,121.51,.025);
    for (const dx of [-.65,.65]) solid([x+dx,.14,121.51],[.15,.28,.31],blue,.029);
  }
  solid([-64.23,.34,118.42],[.59,.68,.55],m.steel,.075);
  box(root,green,.64,.085,.59,-64.23,.72,118.42,.042);

  function parapets(pad:Footprint & {height:number},north:Footprint,south:Footprint,mat:THREE.Material) {
    const {minX:x1,maxX:x2,minZ:z1,maxZ:z2,height:y}=pad;
    for(const x of [x1+.12,x2-.12])wallX(x,z1+.04,z2-.04,y,.70,mat);
    for(const [z,access] of [[z1+.12,north],[z2-.12,south]] as const) {
      wallZ(z,x1,access.minX,y,.70,mat);
      wallZ(z,access.maxX,x2,y,.70,mat);
    }
  }

  const py=pharmacyPad.height, p=pharmacy;
  const clinicWall=finish(0xdedcd0,'plaster'), clinicPanel=finish(0x7986a1,'panel');
  const tile=finish(0xbfcac0,'tile',1.9), wallTile=finish(0x9eb5ad,'tile',1.65);
  const ceiling=finish(0xd4dcd1,'ceiling',2.2), brick=finish(0xadb8ac,'brick');
  const pane=new THREE.MeshStandardMaterial({color:0xa9d8df,roughness:.24,metalness:.10,transparent:true,opacity:.24,depthWrite:false});
  parapets(pharmacyPad,pharmacyNorth,pharmacySouth,brick);
  for(const [a,b] of [[pharmacyPad.minZ,p.minZ],[p.maxZ,pharmacyPad.maxZ]])
    box(root,sidewalk,7.8,.03,b-a,-66,py+.017,(a+b)/2);
  wallX(p.minX,p.minZ,p.maxZ,py,4.0,cream);
  wallX(p.maxX,p.minZ,p.maxZ,py,4.0,cream);
  box(root,tile,p.maxX-p.minX-.26,.027,p.maxZ-p.minZ-.26,(p.minX+p.maxX)/2,py+.018,(p.minZ+p.maxZ)/2);
  for(const x of [p.minX+.143,p.maxX-.143]){
    box(root,wallTile,.044,.86,12.85,x,py+.44,137.8);
    box(root,m.zinc,.058,.063,12.8,x,py+.90,137.8);
    box(root,m.steel,.063,.090,12.8,x,py+.07,137.8);
  }
  for(const z of [p.minZ,p.maxZ]){
    const windows=[[-73.42,-70.58],[-63.02,-60.18]];
    for(const [a,b] of [[p.minX,-73.42],[-70.58,-67.55],[-64.45,-63.02],[-60.18,p.maxX]])
      wallZ(z,a,b,py,4,clinicPanel);
    wallZ(z,-67.55,-64.45,py+2.45,1.55,clinicPanel);
    for(const x of [-67.55,-64.45])box(root,m.zinc,.14,2.45,.32,x,py+1.225,z);
    for(const [a,b] of windows){
      const x=(a+b)/2,w=b-a;
      wallZ(z,a,b,py,1.03,clinicWall);
      wallZ(z,a,b,py+2.58,1.42,clinicPanel);
      solid([x,py+1.805,z],[w-.10,1.49,.041],pane,0);
      for(const frame of [a+.036,x,b-.036])box(root,m.zinc,.063,1.55,.17,frame,py+1.805,z);
      for(const y of [1.033,2.577])box(root,m.zinc,w-.022,.059,.19,x,py+y,z);
      box(root,clinicWall,w+.12,.098,.37,x,py+1.052,z+Math.sign(z-138)*.04,.014);
    }
  }
  box(root,orchid,16.55,.30,14.13,-67.65,py+4.14,137.8,.09);
  box(root,ceiling,15.36,.042,13.05,-67.65,py+3.956,137.8);
  box(root,green,7.4,.20,3.24,-66,py+2.88,144.75,.10);
  box(root,mint,4.9,.06,.18,-66,py+2.753,145.65);
  box(root,glass,6.9,.42,4.95,-69.5,py+4.43,138.0,.045);
  for(const x of [-72.1,-70.3,-68.5,-66.7])box(root,m.zinc,.17,.11,4.99,x,py+4.65,138);
  counter(-72.8,py,138.4,2.60,1.20,green);
  counter(-61.5,py,133.6,2.32,1.24,blue);
  counter(-61.6,py,142.2,2.38,1.26,orchid);
  const privacy=new THREE.MeshStandardMaterial({color:0x82b3ac,roughness:.47,transparent:true,opacity:.56,depthWrite:false});
  const screenPartition=(x:number,z:number,span:number,alongX:boolean)=>{
    const size=(width:number,h:number,depth:number):Vec3=>alongX?[width,h,depth]:[depth,h,width];
    solid([x,py+.59,z],size(span,1.18,.16),clinicPanel,.013);
    solid([x,py+1.82,z],size(span,1.28,.042),privacy);
    solid([x,py+2.916,z],size(span,.868,.16),clinicWall,.010);
    for (const height of [1.18,2.46])
      box(root,m.zinc,...size(span,.061,.186),x,py+height,z,.009);
  };
  screenPartition(-63.8,139.56,.82,false);
  screenPartition(-63.8,(142.3+p.maxZ)/2,p.maxZ-142.3,false);
  screenPartition((-63.7+p.maxX)/2,139.12,p.maxX+63.7,true);
  solid([-63.8,py+2.915,141.15],[.16,.87,2.3],clinicWall,.011);
  for(const z of [140,142.3])box(root,m.zinc,.23,2.47,.073,-63.8,py+1.235,z,.010);
  // The threshold reads as a separate treatment bay while the retail aisle stays open.
  box(root,wallTile,2.98,.015,4.74,-61.97,py+.044,141.78,.010);
  box(root,m.zinc,.22,.021,2.21,-63.80,py+.045,141.15,.004);
  for(const z of [132.45,134.95,141.9]){
    contactShade(root,-74.6,py+.026,z,1.46,2.13);
    solid([-74.60,py+1.04,z],[.78,2.08,1.62],green,.056);
    for(const h of [.47,.98,1.49]){
      box(root,cream,.39,.051,1.40,-74.06,py+h,z);
      box(root,m.zinc,.065,.074,1.43,-73.854,py+h,z);
      for(const [i,dz] of [-.45,-.15,.18,.48].entries()){
        const ht=.12+(i%3)*.035;
        box(root,[cream,blue,orchid,orange][(i+Math.round(h*2))%4],.15,ht,.17,-73.985,py+h+.026+ht/2,z+dz,.009);
        box(root,cream,.008,.035,.115,-73.905,py+h+.066,z+dz,.002);
      }
    }
    box(root,mint,.13,.046,1.35,-74.111,py+1.92,z);
  }
  for(const [bay,z] of [134.4,141.1].entries()){
    const x=-69.65;
    contactShade(root,x,py+.039,z,1.48,3.14);
    solid([x,py+.14,z],[.79,.28,2.50],green,.018);
    solid([x,py+.91,z],[.075,1.54,2.40],clinicWall,.010);
    for(const side of [-1,1])for(const [row,y] of [.35,.81,1.27].entries()){
      solid([x+side*.235,py+y,z],[.43,.061,2.36],clinicWall,.008);
      box(root,m.zinc,.038,.035,2.30,x+side*.446,py+y,z);
      for(let item=0;item<7;item++){
        const offset=-.99+item*.33,height=.19+item%3*.035;
        const tint=[cream,green,blue,orange,orchid][(item+row+bay)%5];
        box(root,tint,.21,height,.23,x+side*.23,py+y+.033+height/2,z+offset,.014);
        box(root,cream,.011,.047,.155,x+side*.339,py+y+.105,z+offset,.003);
      }
    }
    for(const dz of [-1.225,1.225])solid([x,py+.91,z+dz],[.77,1.58,.071],blue,.018);
  }
  solid([-60.9,py+1.13,136.12],[1.09,2.26,2.50],blue,.065);
  for(const z of [135.54,136.68]){
    box(root,glass,.07,1.80,1.04,-61.47,py+1.19,z,.035);
    box(root,mint,.06,.10,.73,-61.51,py+1.91,z);
  }
  solid([-60.85,py+.45,140.48],[1.22,.9,1.9],cream,.07);
  box(root,wallTile,1.10,.16,1.79,-60.85,py+.94,140.48,.060);
  box(root,finish(0xece4d9,'fabric'),.88,.12,.41,-60.85,py+1.067,139.90,.04);
  searchable.push(fixtureCase('pharmacy-aid-station','aid','medkit',['medical'],
    [-60.18,py,143.70],-Math.PI/2,'district'));
  for(const z of [133.25,137.84,142.35])light(-70.7,py+3.50,z,0xcff5ee);
  light(-66,py+3.50,141.25,0xddeff9);

  const vy=parkingPad.height, k=parkingKiosk;
  parapets(parkingPad,parkingNorth,parkingSouth,blue);
  box(root,m.asphalt,24.26,.030,27.35,195.5,vy+.016,130,.04);
  for(const x of [193.75,202.25])box(root,cream,.09,.022,27,x,vy+.043,130);
  for(const z of [118,122.1,126.2,130.3,134.4,138.5,142.6]){
    for(const x of [188.6,204.9])box(root,cream,x<195?7.8:4.35,.022,.095,x,vy+.044,z);
  }
  for(const [x,z,w,d,tint] of [[188.2,120.05,2.10,3.72,cream],[189.1,127.95,2.38,4.0,green],[205.05,122.1,2.12,3.6,orange]] as const) {
    for(const side of [-1,1])for(const dz of [-d*.29,d*.29]){
      const wheel=cylinder(root,m.rubber,.31,.23,x+side*w*.47,vy+.31,z+dz,14);wheel.rotation.z=Math.PI/2;
      const hub=cylinder(root,m.zinc,.145,.031,x+side*(w*.47+.13),vy+.31,z+dz,10);hub.rotation.z=Math.PI/2;
    }
    solid([x,vy+.61,z],[w,.64,d],tint,.18);
    solid([x,vy+1.05,z-.14],[w*.87,.50,d*.62],glass,.13);
    box(root,tint,w*.86,.13,d*.57,x,vy+1.34,z-.17,.075);
    for(const side of [-1,1])box(root,side<0?amber:mint,w*.65,.11,.07,x,vy+.66,z+side*d*.503,.025);
  }
  wallZ(k.minZ,k.minX,k.maxX,vy,3.1,cream);
  doorZ(k.maxZ,k.minX,k.maxX,vy,3.1,187.8,2.3,blue);
  for(const x of [k.minX,k.maxX])wallX(x,k.minZ,k.maxZ,vy,3.1,cream);
  box(root,blue,6.15,.25,7.1,187.2,vy+3.18,138.7,.08);
  box(root,glass,.07,1.36,3.82,k.maxX+.15,vy+1.75,138.1,.05);
  counter(186,vy,138.7,1.50,2.0,blue);
  light(187.3,vy+2.97,138.4,0xb7e7f8);
  counter(205.35,vy,136,1.76,1.15,green);
  for(const z of [131.7,140.2]){
    solid([205.95,vy+1.05,z],[.82,2.10,.79],blue,.055);
    box(root,glass,.08,.60,.52,205.51,vy+1.56,z,.03);
    box(root,mint,.09,.09,.42,205.50,vy+1.64,z);
  }
  for(const z of [114.55,145.25]){
    for(const x of [194.44,201.56]){
      const approach=z<120?parkingNorth:parkingSouth;
      const y=approach.northY+(approach.southY-approach.northY)*(z-approach.minZ)/(approach.maxZ-approach.minZ);
      solid([x,y+.47,z],[.25,.94,.25],blue,.045);
      box(root,cream,.27,.13,.27,x,y+.68,z,.025);
    }
  }
}
