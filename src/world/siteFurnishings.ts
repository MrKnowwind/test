import { IcosahedronGeometry, type Group } from 'three';
import type { MapInteraction, Vec3, WorldQueries } from '../contracts/demo.ts';
import type { ItemId, Tag } from '../raid/catalog.ts';
import type { CaseKind, Risk } from '../raid/loot.ts';
import { box, cylinder, mesh } from './detail/geometry.ts';
import { finish, type Materials } from './detail/materialLibrary.ts';
import { caseFixtureSolid, fixtureCase, fixtureSizes, type FixtureCase } from './caseFixtures.ts';
import { roads, footpaths } from './roads.ts';
import { spawnPoints, regularExits } from './raidPlan.ts';
import { createWorldQueries, dock, type Solid } from './worldQueries.ts';
import { shipLevels } from './harborPlan.ts';
import { lab } from './researchPlan.ts';
import { coldChainPad, northTerrace, terrainHeight } from './terrainPlan.ts';
import { innPad } from './innPlan.ts';
import { residentialPad } from './southPlan.ts';

type FixturePlan = readonly [string, CaseKind, ItemId, readonly Tag[], Risk, Vec3, number];
const relativeFixtures: readonly FixturePlan[] = [
  ['ship-medical-supplies','aid','medkit',['medical'],'district',[-193.75,shipLevels.cabin,-13.5],0],
  ['ship-cabin-e-luggage','duffel','sealbag',['personal','provisions'],'outer',[-226.2,shipLevels.cabin,-28.3],Math.PI],
  ['ship-office-safe','safe','manual',['documents','nautical'],'high',[-205.25,shipLevels.cabin,24.75],Math.PI/2],
  ['ship-service-bin','bin','sealbag',['personal','nautical'],'outer',[-194.25,shipLevels.upper,-64.1],0],
  ['terminal-luggage-rack','cage','sealbag',['personal','shipping'],'district',[-149.3,0,-88.7],Math.PI/2],
  ['warehouse-side-bin','bin','seals',['mechanical','shipping'],'outer',[-12.45,0,6.85],Math.PI/2],
  ['warehouse-shipping-desk','files','manual',['documents','shipping'],'district',[6.9,0,13.1],Math.PI],
  ['cold-chain-floor-cabinet','cold','medkit',['medical','research'],'district',[44.3,coldChainPad.height,39.2],-Math.PI/2],
  ['plant-maintenance-locker','cabinet','gauge',['mechanical','electronics'],'district',[130,3.2,-43],Math.PI],
  ['switchgear-floor-panel','panel','terminal',['electronics','mechanical'],'district',[124.6,0,-79.2],-Math.PI/2],
  ['research-secure-safe','safe','terminal',['research','electronics'],'high',[44.1,lab.y,-165.8],Math.PI],
  ['customs-files-cabinet','files','manual',['documents','shipping'],'district',[-136.5,northTerrace.height,-169.7],Math.PI],
  ['house-a-floor-bag','duffel','sealbag',['personal','provisions'],'outer',[-142.6,residentialPad.height,128.7],Math.PI/2],
  ['inn-crew-duffel','duffel','sealbag',['personal','provisions'],'outer',[86.1,innPad.height+3.25,119.25],Math.PI/2],
];

function hasFloor(world:WorldQueries,[x,y,z]:Vec3,halfX:number,halfZ:number,height:number) {
  return [0,-halfX,halfX].every(dx=>[0,-halfZ,halfZ].every(dz=>{
    const ground=world.groundHeight?.([x+dx,y+.08,z+dz],0);
    return ground!=null && Math.abs(y-ground)<.035 && world.bodyClear?.([x+dx,y+.016,z+dz],.07,height);
  }));
}

export function addRegionalFixtures(solids:Solid[],existing:readonly MapInteraction[]):FixtureCase[] {
  const world=createWorldQueries(solids);
  const fixtures:FixtureCase[]=[];
  for(const [id,kind,item,tags,risk,[x,y,z],yaw] of relativeFixtures){
    const [w,h,d]=fixtureSizes[kind];
    const dx=Math.sin(yaw), dz=Math.cos(yaw), alongZ=Math.abs(dx)>.5;
    const halfX=(alongZ?d:w)/2,halfZ=(alongZ?w:d)/2;
    for(const side of [0,.68,-.68,1.34,-1.34]){
      const base:Vec3=[x+side*dz,y,z-side*dx];
      if([...existing,...fixtures].some(t=>Math.abs(t.position[1]-y)<1.8 &&
        Math.hypot(t.position[0]-base[0],t.position[2]-base[2])<1.25))continue;
      if(!hasFloor(world,base,halfX,halfZ,h))continue;
      const approach:Vec3=[base[0]+(d/2+1.08)*dx,y,base[2]+(d/2+1.08)*dz];
      if(!world.bodyClear?.(approach,.43,1.8) || !hasFloor(world,approach,.32,.32,1.8))continue;
      // Keep hinge travel and the path from the aisle to the handle clear.
      if(!hasFloor(world,[base[0]+(d/2+.46)*dx,y,base[2]+(d/2+.46)*dz],
        alongZ?.34:halfX,alongZ?halfZ:.34,Math.max(1,h)))continue;
      const fixture=fixtureCase(id,kind,item,tags,base,yaw,risk);
      fixtures.push(fixture);
      solids.push(caseFixtureSolid(fixture));
      break;
    }
  }
  return fixtures;
}

type RouteStyle='cargo'|'utility'|'public';
const climbSites: readonly (readonly [string,number,number,RouteStyle,(-1|1)?])[] = [
  ['quay-service',-162,-29,'cargo'],['wharf-pallets',-145,27,'cargo'],
  ['transfer-yard',-91,36,'cargo'],['freight-marshalling',-29,31,'cargo',-1],
  ['chain-yard',45,9,'utility'],['switchyard',131,-65,'utility'],
  ['east-maintenance',186,19,'utility'],['control-service',208,-38,'utility'],
  ['research-yard',23,-112,'utility',-1],['annex-service',185,-168,'utility'],
  ['north-customs',-123,-185,'public'],['north-terrace',-107,-194,'public'],
  ['neighborhood',-83,109,'public'],['market-service',-56,150,'cargo'],
  ['community-garden',61,118,'public'],['transit-service',148,139,'public',-1],
];
export type ClimbRoute = { id:string; from:Vec3; direction:Vec3; edges:readonly number[]; tops:readonly number[] };

export function buildClimbFurniture(root:Group,m:Materials,solids:Solid[],anchors:readonly {position:Vec3}[]):ClimbRoute[] {
  const world=createWorldQueries(solids);
  const routes:ClimbRoute[]=[];
  const yellow=finish(0xc5a55f,'paint'), teal=finish(0x537e7c,'panel'), terracotta=finish(0x92715c,'brick');
  const leaf=finish(0x4e8069,'paint'), buds=finish(0x7da285,'paint'), foliage=new IcosahedronGeometry(1,0);
  const lengths=[1.7,1.56,2.38], heights=[.72,1.53,2.41];
  const offsets=[0,3,-3,6,-6,9,-9];
  for(const [id,cx,cz,style,sign=1] of climbSites){
    site: for(const bx of offsets)for(const bz of offsets){
      const x=cx+bx,start=cz+bz,zEnd=start+sign*(lengths[0]+lengths[1]+lengths[2]);
      const centerZ=(start+zEnd)/2;
      const y=terrainHeight(x,centerZ)??(x>dock.minX&&x<dock.maxX&&centerZ>dock.minZ&&centerZ<dock.maxZ?dock.y:0);
      if([...roads,...footpaths].some(r=>x+1.42>r.x1&&x-1.42<r.x2&&
        Math.max(start,zEnd)+1.15>r.z1&&Math.min(start,zEnd)-1.15<r.z2))continue;
      if([...anchors,...spawnPoints,...regularExits].some(t=>Math.abs(t.position[1]-y)<3&&
        Math.hypot(t.position[0]-x,t.position[2]-centerZ)<4.3) ||
        routes.some(t=>Math.hypot(t.from[0]-x,t.from[2]-start)<8))continue;
      if([start,centerZ,zEnd].some(z=>world.blockedDistance([x,y+.024,z],[0,1,0],14)!==null))continue;
      if(!hasFloor(world,[x,y,centerZ],1.35,Math.abs(zEnd-start)/2+.85,4.25))continue;
      const from:Vec3=[x,y,start-sign*.50];
      const edges:number[]=[],tops:number[]=[],steps:Solid[]=[];
      let edge=start;
      for(const [index,length] of lengths.entries()){
        const far=edge+sign*length, top=y+heights[index];
        steps.push({min:[x-1.08,y,Math.min(edge,far)],max:[x+1.08,top,Math.max(edge,far)]});
        edges.push(edge);tops.push(top);edge=far;
      }
      const candidate=createWorldQueries([...solids,...steps]);
      if(!edges.every((edge,index)=>{
        const footing:Vec3=[x,index?tops[index-1]:y,edge-sign*.50];
        const climb=candidate.climbLedge?.(footing,[0,0,sign],.36,1.8,true);
        return climb&&Math.abs(climb.landing[1]-tops[index])<.001;
      }))continue;
      for(const [index,length] of lengths.entries()){
        const edge=edges[index];
        const height=heights[index], far=edge+sign*length,z=(edge+far)/2;
        const shell=style==='cargo'?m.timber:style==='utility'?teal:terracotta;
        box(root,shell,2.14,height-.072,length,x,y+(height-.072)/2,z,.055).castShadow=true;
        box(root,style==='public'?m.concrete:m.zinc,2.16,.072,length-.068,x,y+height-.036,z,.027);
        box(root,yellow,1.89,.015,.094,x,y+height-.003,edge+sign*.12,.004);
        for(const side of [-1,1]){
          if(style==='cargo'){
            for(const offset of [-.38,0,.38])box(root,m.steel,.054,height*.80,.084,x+side*1.076,y+height*.47,z+offset,.012);
            box(root,m.steel,.055,.136,length-.16,x+side*1.081,y+.12,z,.015);
          }else if(style==='utility'){
            box(root,m.steel,.048,height*.48,length*.68,x+side*1.077,y+height*.44,z,.020);
            for(const j of [-2,-1,0,1,2])box(root,m.zinc,.036,.040,length*.45,x+side*1.102,y+height*.44+j*.059,z,.006);
            const port=cylinder(root,yellow,.13,.046,x+side*1.106,y+height*.76,z,length>2?16:12);
            port.rotation.z=Math.PI/2;
          }else {
            box(root,m.concrete,.064,.091,length-.12,x+side*1.082,y+.26,z,.017);
            box(root,m.zinc,.030,.15,length*.48,x+side*1.12,y+height*.69,z,.015);
          }
        }
      }
      solids.push(...steps);
      for(const side of [-1,1]){
        const ax=x+side*2.65,az=start+sign*.95;
        if([...roads,...footpaths].some(r=>ax+.92>r.x1&&ax-.92<r.x2&&az+.92>r.z1&&az-.92<r.z2) ||
          anchors.some(t=>Math.abs(t.position[1]-y)<2&&Math.hypot(t.position[0]-ax,t.position[2]-az)<2))continue;
        if(!hasFloor(candidate,[ax,y,az],.54,.59,1.16))continue;
        const h=style==='utility'?.93:style==='public'?.53:.48;
        const mat=style==='utility'?teal:style==='public'?m.concrete:m.timber;
        box(root,mat,.88,h,1.05,ax,y+h/2,az,.048);
        if(style==='utility'){
          box(root,m.steel,.95,.072,1.08,ax,y+h-.045,az,.020);
          for(const dz of [-.31,.31]){
            cylinder(root,m.zinc,.119,.08,ax,y+h+.025,az+dz,12);
            box(root,yellow,.21,.055,.083,ax,y+h+.074,az+dz,.014);
          }
          box(root,m.zinc,.024,.217,.50,ax-side*.444,y+.54,az,.012);
        }else if(style==='public'){
          box(root,terracotta,.93,.082,1.09,ax,y+h-.027,az,.022);
          for(const [i,dz] of [-.37,-.18,0,.18,.37].entries()){
            const tuft=mesh(root,foliage,i%2?leaf:buds,ax+(i%3-1)*.14,y+h+.17+i%2*.11,az+dz);
            tuft.scale.set(.20,.31,.19);
            tuft.rotation.z=(i-2)*.19;
          }
        }else{
          for(const dz of [-.31,.31])box(root,m.steel,.904,.064,.13,ax,y+.11,az+dz,.014);
          for(const dx of [-.29,.29])box(root,m.zinc,.073,.015,.97,ax+dx,y+h+.007,az,.005);
        }
        solids.push({min:[ax-.47,y,az-.55],max:[ax+.47,y+h+(style==='utility'?.105:0),az+.55]});
        break;
      }
      routes.push({id,from,direction:[0,0,sign],edges,tops});
      break site;
    }
  }
  return routes;
}
