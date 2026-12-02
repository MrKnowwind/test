import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { itemSpecs } from '../src/raid/catalog.ts';
import { makeLootModel } from '../src/presentation/lootModels.ts';
import { makeCaseModel } from '../src/world/detail/caseModels.ts';
import { caseTypes } from '../src/raid/loot.ts';
import { fixtureSizes, isFixtureCase } from '../src/world/caseFixtures.ts';
import { createPlayer, findInteraction } from '../src/player/controller.ts';
import { createEnvironment, mapInteractions } from '../src/world/environment.ts';
import { createFirstMap } from '../src/world/firstMap.ts';
import { loosePoints } from '../src/world/loosePoints.ts';
import { addSearchContainers } from '../src/app/containers.ts';
import { auditStructure } from './scene-geometry-audit.mjs';
import { eastCabins, westGuestCabins, shipLevels } from '../src/world/harborPlan.ts';
import { dropPlacement } from '../src/world/dropPlacement.ts';

function signature(root){
  root.updateMatrixWorld(true);const parts=[];
  root.traverse(o=>{if(o.isMesh){const box=new THREE.Box3().setFromObject(o);parts.push([o.geometry.attributes.position.count,...box.min.toArray(),...box.max.toArray()].map(n=>n.toFixed(4)).join(','));}});
  return parts.sort().join('|');
}

test('all 98 item IDs have distinct grounded procedural forms and clone independently',()=>{
  const signatures=new Set();
  for(const id of Object.keys(itemSpecs)){
    const model=makeLootModel(id),copy=makeLootModel(id),b=new THREE.Box3().setFromObject(model);
    assert.ok(Number.isFinite(b.min.y)&&Math.abs(b.min.y)<.0001,id+' grounded');
    assert.ok(b.getSize(new THREE.Vector3()).length()>.10,id+' readable size');
    const s=signature(model);assert.ok(s.length>0&&!signatures.has(s),id+' distinct mesh recipe');signatures.add(s);
    assert.equal(signature(copy),s);copy.position.x=10;assert.equal(model.position.x,0);
  }assert.equal(signatures.size,Object.keys(itemSpecs).length);
});

test('each case class has distinguishable geometry and keeps its lid, door or drawer open',()=>{
  const signatures=new Set();
  for(const tabletop of [true,false])for(const kind of Object.keys(caseTypes)){
    const c=makeCaseModel(kind,tabletop),b=new THREE.Box3().setFromObject(c.root);
    assert.ok(Math.abs(b.min.y)<.0001,kind);
    const closed=signature(c.root), before=c.indicator.material;
    assert.ok(!signatures.has(closed)||!tabletop,kind);
    if(tabletop)signatures.add(closed);
    assert.equal(c.open(),true);
    assert.notEqual(c.indicator.material,before);
    const opened=signature(c.root);
    assert.notEqual(opened,closed,kind);
    assert.equal(c.open(),false);
    assert.equal(signature(c.root),opened);
  }
  assert.equal(signatures.size,Object.keys(caseTypes).length);
});

test('the depth-tested white outlines use normal/focused widths, hide after empty or distance and follow dropped items',()=>{
  const scene=new THREE.Group(),items=[{id:'fixed',kind:'loot',item:'medkit',quantity:1,label:'test',position:[0,.12,0]},{id:'drop',kind:'loose',item:'coil',quantity:1,label:'test',position:[2,.12,0]}];
  const c=addSearchContainers({scene,interactions:items,blockedDistance:()=>.12});
  const renderer={getDrawingBufferSize:v=>v.set(1280,720),getPixelRatio:()=>1};
  c.updateHighlights(renderer,[0,1.55,2],'fixed',new Set());
  const fixed=scene.getObjectByName('container-fixed').getObjectByName('interaction-outline'),drop=scene.getObjectByName('goods-drop').getObjectByName('interaction-outline');
  assert.ok(fixed.visible&&drop.visible);assert.equal(fixed.children[0].material.uniforms.width.value,2.3);
  assert.equal(drop.children[0].material.uniforms.width.value,1.3);assert.ok(drop.children[0].material.depthTest);assert.equal(drop.children[0].material.depthWrite,false);
  c.updateHighlights(renderer,[0,1.55,2],undefined,new Set(['fixed']));assert.equal(fixed.visible,false);
  c.open('fixed');
  c.updateHighlights(renderer,[0,1.55,2],'fixed',new Set(['fixed']));
  const open=scene.getObjectByName('container-fixed').getObjectByName('interaction-outline');
  assert.ok(open.visible);assert.notEqual(open,fixed);
  c.updateHighlights(renderer,[100,1.55,100],undefined,new Set());assert.equal(drop.visible,false);
  c.remove('drop');assert.equal(scene.getObjectByName('goods-drop'),undefined);c.dispose();
});

const environment=createEnvironment(),map=createFirstMap(42,environment);

test('street-room windows are recessed into the wall while keeping the opening physically glazed', async () => {
  const { isStreetBuilding, streetPlans } = await import('../src/world/portBlocks.ts');
  for (const plan of streetPlans.filter(isStreetBuilding)) {
    const windows = plan.edges.filter(edge=>!edge.passage && !edge.other && edge.cell.room==='a');
    for (const edge of windows) {
      const [x,z]=[edge.x+edge.nx*.50,edge.z+edge.nz*.50];
      const direction=[-edge.nx,0,-edge.nz];
      const wall=map.blockedDistance([x,1.25,z],direction, .7);
      const pane=map.blockedDistance([x,1.99,z],direction, .7);
      assert.ok(wall!==null && pane!==null && pane-wall>.065,plan.name);
    }
  }
});

test('roadside courts keep their full pads off mapped lanes and on level ground', async () => {
  const { roads, footpaths } = await import('../src/world/roads.ts');
  const { terrainHeight } = await import('../src/world/terrainPlan.ts');
  const courts = environment.streetCourts;
  assert.equal(courts.length, 27);
  for (const [x,z] of courts) {
    assert.ok(![...roads,...footpaths].some(lane =>
      x+5>lane.x1 && x-5<lane.x2 && z+4>lane.z1 && z-4<lane.z2), `${x},${z}`);
    assert.ok(!courts.some(([px,pz])=>(x!==px||z!==pz) && Math.abs(px-x)<10 && Math.abs(pz-z)<8));
    for (const dx of [-4.6,4.6]) for (const dz of [-3.65,3.65])
      assert.ok(Math.abs(terrainHeight(x+dx,z+dz) ?? 0) < .04);
  }
});

test('roadside shelter openings face the pedestrian approach and stay clear of furniture', async () => {
  const { roads,footpaths } = await import('../src/world/roads.ts');
  const shelters=[];
  map.scene.traverse(object=>{if(object.name==='street-waiting-shelter')shelters.push(object);});
  assert.ok(shelters.length>=8);
  for(const shelter of shelters){
    const {x,z}=shelter.getWorldPosition(new THREE.Vector3());
    const forward=new THREE.Vector3(0,0,1).applyQuaternion(shelter.getWorldQuaternion(new THREE.Quaternion()));
    const closest=[...roads,...footpaths].map(lane=>new THREE.Vector3(
      THREE.MathUtils.clamp(x,lane.x1,lane.x2)-x,0,THREE.MathUtils.clamp(z,lane.z1,lane.z2)-z))
      .sort((a,b)=>a.lengthSq()-b.lengthSq())[0];
    assert.ok(forward.dot(closest)>0,`shelter at ${x}, ${z} faces the route`);
    for(const distance of [.4,1.5,2.8])assert.ok(map.bodyClear(
      [x+distance*forward.x,0,z+distance*forward.z],.36,1.8),`clear apron at ${x}, ${z}`);
  }
});
test('the five passenger cabins have reachable wall-side furniture and both warehouse doors share a clear aisle',()=>{
  for(const {headWall,nightstand:[x,z]} of [...eastCabins,...westGuestCabins]){
    const base=shipLevels.cabin;
    const desk=environment.solids.find(s=>s.min[0]<x&&s.max[0]>x&&s.min[2]<z&&s.max[2]>z&&Math.abs(s.max[1]-base-.64)<.002);
    assert.ok(desk&&desk.min[2]-headWall<.15,`nightstand at ${x},${z}`);
    assert.ok(map.bodyClear([x,base,z+1.02],.33,1.8),`approach at ${x},${z}`);
  }
  for(let z=-5.6;z<=21.7;z+=.15)assert.ok(map.bodyClear([-4,0,z],.34,1.8),`warehouse aisle at ${z}`);
});
test('large exposed wall, soffit and fascia surfaces have no competing near-coplanar finish',()=>{
  const result=auditStructure(environment);
  assert.ok(result.faces>100000);
  assert.deepEqual(result.visible,[]);
});
test('outdoor resource sites are supported, varied, and seeded without changing original fixed containers',()=>{
  assert.equal(environment.outdoorLoot.length,30);
  assert.equal(map.interactions.filter(t=>t.kind==='loot'&&!t.fixture).length,203);
  for(const s of environment.outdoorLoot){const d=map.blockedDistance(s.position,[0,-1,0],2);assert.ok(d!==null&&Math.abs(d-.12)<.01,s.id);}
  const generated=seed=>loosePoints(seed,mapInteractions,p=>map.blockedDistance(p,[0,-1,0],3),environment.outdoorLoot);
  assert.deepEqual(generated(42),generated(42));assert.notDeepEqual(generated(42),generated(43));
  const avg=Array.from({length:256},(_,seed)=>generated(seed).length).reduce((a,b)=>a+b,0)/256;
  assert.ok(avg>20&&avg<30,`mean ${avg}`);
});

test('container geometry does not sink into physical furniture or walls',()=>{
  const visuals=addSearchContainers(map);
  for(const t of map.interactions.filter(t=>t.kind==='loot')){
    const o=map.scene.getObjectByName('container-'+t.id),b=new THREE.Box3().setFromObject(o);
    for(const s of environment.solids){
      if(s.floor||s.fixtureId===t.id)continue;
      const overlap=[0,1,2].map(k=>Math.min(b.max.getComponent(k),s.max[k])-Math.max(b.min.getComponent(k),s.min[k]));
      assert.ok(!overlap.every(n=>n>.015),t.id+' overlaps '+JSON.stringify(s));
    }
  }
  for(const t of map.interactions.filter(t=>t.kind==='loot'||t.kind==='loose'))visuals.remove(t.id);
  visuals.dispose();
});

test('each installed floor container can be aimed at, opened and kept out of its neighboring furniture',()=>{
  const visuals=addSearchContainers(map);
  const cases=map.interactions.filter(isFixtureCase);
  assert.ok(cases.length>=60);
  for(const t of cases){
    const root=map.scene.getObjectByName('container-'+t.id);
    const [x,y,z]=t.fixture, depth=fixtureSizes[t.search.kind][2];
    const dx=Math.sin(t.yaw),dz=Math.cos(t.yaw);
    const accessible=[.92,1.18,1.4].some(distance=>[-.46,0,.46].some(side=>{
      const front=depth/2+distance;
      const feet=[x+dx*front+dz*side,y,z+dz*front-dx*side];
      if(!map.bodyClear(feet,.36,1.8))return false;
      const eye=[feet[0],feet[1]+1.65,feet[2]];
      const delta=t.position.map((n,i)=>n-eye[i]),length=Math.hypot(...delta);
      return findInteraction(map,map.interactions,new Set(),eye,delta.map(n=>n/length))?.id===t.id;
    }));
    assert.ok(accessible,t.id);
    visuals.open(t.id);
    for(const part of root.children[0].children.filter(o=>o.name==='case-moving-part')){
      const bounds=new THREE.Box3().setFromObject(part);
      assert.ok(!environment.solids.some(s=>s.fixtureId!==t.id&&!s.floor&&!s.slope&&
        [0,1,2].every(i=>Math.min(bounds.max.getComponent(i),s.max[i])-Math.max(bounds.min.getComponent(i),s.min[i])>.020)),t.id);
    }
  }
  assert.equal(cases.filter(t=>t.id.startsWith('ship-cabin-a-')).length,1);
  assert.ok(map.interactions.some(t=>t.id==='ship-cabin-a'&&!t.fixture));
  for(const t of map.interactions.filter(t=>t.kind==='loot'||t.kind==='loose'))visuals.remove(t.id);
  visuals.dispose();
});

test('all new climbing routes can connect their three steps under the actual controller',()=>{
  assert.ok(environment.climbRoutes.length>=12);
  for(const route of environment.climbRoutes){
    const sign=route.direction[2];
    const player=createPlayer(new THREE.PerspectiveCamera(),map,{id:route.id,position:route.from,yaw:sign>0?Math.PI:0});
    const step=(jumpPressed=false,forward=0)=>player.move(1/60,{strafe:0,forward,running:false,lookX:0,lookY:0,jumpPressed},false);
    for(let j=0;j<route.edges.length;j++){
      if(j)for(let i=0;i<40&&(route.edges[j]-player.feet[2])*sign>.48;i++)step(false,1);
      step(true);
      for(let i=0;i<35;i++)step();
      assert.ok(player.grounded&&Math.abs(player.feet[1]-route.tops[j])<.01,route.id+' step '+(j+1));
    }
  }
});

test('fixed containers and every preplaced loose-loot site in 256 seeds rest on visible scenery',()=>{
  const fixtures=[];
  map.scene.updateMatrixWorld(true);
  const scenery=environment.scene.children[0];
  scenery.traverseVisible(object=>{if(object.isMesh)fixtures.push(object);});
  assert.ok(fixtures.length>1000);
  const placements=new Map();
  for(const target of map.interactions)if(target.kind==='loot'||target.kind==='loose')placements.set(target.id,target);
  for(let seed=0;seed<256;seed++){
    for(const target of loosePoints(seed,mapInteractions,p=>map.blockedDistance(p,[0,-1,0],3),environment.outdoorLoot))
      placements.set(target.id,target);
  }
  const ray=new THREE.Raycaster();
  ray.far=.12;
  for(const t of placements.values()){
    const [x,y,z]=t.kind==='loot'&&t.fixture?t.fixture:t.position;
    const probe=[x,y+(t.kind==='loot'?.16:0),z];
    const base=t.kind==='loot'&&t.fixture?map.groundHeight([x,y+.04,z],.01):
      (probe[1]-(map.blockedDistance(probe,[0,-1,0],1.76)??NaN));
    assert.ok(Number.isFinite(base),t.id);
    ray.set(new THREE.Vector3(x,base+.04,z),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObjects(fixtures,false)[0];
    assert.ok(hit&&Math.abs(hit.point.y-base)<.08,t.id);
  }
});

test('airborne item placement settles to a collision surface and rejects closed water',()=>{
  const position=dropPlacement(map,[151,14,-21],0,[]);
  assert.ok(position&&Math.abs(position[1]-.15)<.001);
  for(const [feet,yaw] of [[[167.2,8,-20],Math.PI/2],[[156,12,-33],-Math.PI/2]]){
    const drop=dropPlacement(map,feet,yaw,[]);
    assert.ok(drop);
    assert.ok(map.bodyClear([drop[0],drop[1]-.125,drop[2]],.16,.4));
  }
  assert.equal(dropPlacement(map,[161,12,-32],0,[]),undefined);
  assert.equal(dropPlacement(map,[-178,15,10],0,[]),undefined);
});

test('visual land continues beyond three shores but does not extend the playable map',()=>{
  map.scene.updateMatrixWorld(true);const ray=new THREE.Raycaster();
  for(const [x,z] of [[-115,-222],[26,-224],[160,-230],[230,-150],[231,30],[228,130],[26,184],[-110,184],[160,188]]){
    ray.set(new THREE.Vector3(x,120,z),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObject(map.scene,true)[0];assert.ok(hit&&hit.point.y> -1,`land at ${x}, ${z}`);
    assert.equal(map.bodyClear([x,hit.point.y,z],.36,1.8),false);
  }
});
