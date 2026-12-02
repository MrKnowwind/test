import assert from 'node:assert/strict';
import test from 'node:test';
import { createFirstMap } from '../src/world/firstMap.ts';
import { districtPoint as at } from '../src/world/layout.ts';
import { lab, rampHeight } from '../src/world/worldQueries.ts';
import { supplySites } from '../src/world/supplySites.ts';
import { Box3, Group, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { addSearchContainers } from '../src/app/containers.ts';
import { createPlayer, findInteraction } from '../src/player/controller.ts';
import { createRaid } from '../src/raid/raid.ts';
import { itemSpecs, packs } from '../src/raid/catalog.ts';
import { districtRoutes } from './fixtures/district-routes.mjs';
import { isLabLevel, labLift, researchPad, researchBuildingFloor, researchUpperY } from '../src/world/researchPlan.ts';
import { communityPad, residentialPad, residentialSteps, southInteractions, southernKerb, transitPad } from '../src/world/southPlan.ts';
import { marketArea, marketInteractions, parkingPad, pharmacyPad } from '../src/world/marketPlan.ts';
import { innArea, innBuilding, innDoorX, innFloor, innInteractions, innPad, innStair, innUpperY } from '../src/world/innPlan.ts';
import { archiveFloor, archivePad, archiveStair, archiveUpperY, observationPad, researchAnnexArea, researchAnnexInteractions, ridgeCrest } from '../src/world/researchAnnexPlan.ts';
import { houses, observatoryFloor, observatoryUpperY, terrainHeight, tidalWalk } from '../src/world/terrainPlan.ts';
import { plantedIslands } from '../src/world/arcology.ts';
import { roads } from '../src/world/roads.ts';
import { freightHalls } from '../src/world/upperRoutes.ts';
import { controlStair, drainCrossings, officeStair, restrictedWater, sortingStair, worksiteInteractions, worksitePlace } from '../src/world/worksitePlan.ts';
import { dispatchUpperY, shipDeck, shipLevels } from '../src/world/harborPlan.ts';

const map = createFirstMap(42);
const radius=.36, height=1.8;

test('the south loading pack is reachable and the seven ground packs have distinct physical bounds', () => {
  const target = map.interactions.find(t => t.id === 'evac-daypack');
  const eye = [-24, 1.65, 142.1];
  const delta = target.position.map((coordinate, index) => coordinate - eye[index]);
  const length = Math.hypot(...delta);
  const raid = createRaid('pack', 42, map);
  assert.equal(findInteraction(map, raid.targets, raid.consumed, eye, delta.map(v => v / length)), target);
  assert.ok(raid.equipPack(target.id, undefined, [-24, .18, 142.1]));
  assert.equal(raid.backpack.equipped.item, 'daypack');

  const interactions = Object.keys(packs).map((item, index) => ({
    id: item, kind: 'loose', item, label: itemSpecs[item].name, quantity: 1, position: [index, .18, 0],
  }));
  const scene = new Group();
  addSearchContainers({ scene, interactions, blockedDistance: () => .18 });
  const sizes = new Set(interactions.map(({id}) => {
    const root = scene.getObjectByName('goods-' + id);
    const bounds = new Box3().setFromObject(root);
    assert.ok(Math.abs(bounds.min.y) < .005, id + ' contacts the floor');
    return bounds.getSize(new Vector3()).toArray().map(n => n.toFixed(2)).join(',');
  }));
  assert.equal(sizes.size, interactions.length);
});

test('each roadside site has two ground stores and a reachable elevated store', () => {
  for (const site of supplySites) {
    const { x, z } = site;
    visible([x - 3, 0, z + 3.3], site.id + '-stock');
    visible([x + 3, 0, z + 3.3], site.id + '-tools');
    for (let step = 0; step < site.height / 1.6; step++) {
      const feet = [x + 10, step * 1.6 + .7, z + 4.85 - step * 2.6];
      const landing = map.climbTarget(feet, [0, 0, -1], radius, height);
      assert.ok(landing, `${site.id}: step ${step + 1} is blocked`);
      assert.ok(Math.abs(landing[1] - (step + 1) * 1.6) < .01);
    }
    const topZ = z + 3 - (site.height / 1.6 - 1) * 2.6;
    const from = [x + 10, site.height, topZ];
    const bridge = map.moveBody(from, -5.7, 0, 0, radius, height);
    assert.ok(Math.abs(bridge[0] - (x + 4.3)) < .01, site.id + ' bridge');
    const deck = map.moveBody(bridge, 0, 0, z - 9.3 - bridge[2], radius, height);
    const approach = map.moveBody(deck, -4.3, 0, 0, radius, height);
    assert.ok(Math.abs(approach[0] - x) < .01, site.id + ' deck');
    visible(approach, site.id + '-upper');
  }
});
function walk(start, route, district) {
 if(district){ const point=at(district,start); route=route.map(([x,z])=>{ const p=at(district,[x,0,z]); return [p[0],p[2]]; }); start=point; }
 let feet=start;
 for(const [x,z] of route){
  const steps=Math.max(1,Math.ceil(Math.hypot(x-feet[0],z-feet[2])/.14));
  const dx=(x-feet[0])/steps,dz=(z-feet[2])/steps;
  for(let i=0;i<steps;i++)feet=map.moveGrounded(feet,dx,dz,radius,height);
  assert.ok(Math.hypot(feet[0]-x,feet[2]-z)<.01,'Blocked en route to '+[x,z]+' at '+feet);
 }
 return feet;
}
function visible(feet,id){
 const target=map.interactions.find(t=>t.id===id);
 const eye=[feet[0],feet[1]+1.65,feet[2]];
 const delta=target.position.map((v,i)=>v-eye[i]),distance=Math.hypot(...delta);
 assert.ok(distance<2.7,id+' is too far '+distance);
 assert.equal(map.blockedDistance(eye,delta.map(v=>v/distance),distance-.24),null,id+' is occluded');
 assert.ok(map.scene.getObjectByName(id),id+' has no pickup model');
}

test('eight safe spawns can all walk to their one open, opposite-side extraction',()=>{
 assert.equal(map.spawnPoints.length,8);
 for(const {id,seed,waypoints} of districtRoutes){
  const raid=createRaid('route-'+id,seed,map);
  assert.equal(raid.spawn.id,id);
  assert.equal(map.bodyClear(raid.spawn.position,radius,height),true);
  assert.equal(map.groundHeight(raid.spawn.position,radius),raid.spawn.position[1]);
  const open=map.exits.filter(exit=>raid.exitStatus(exit).kind==='ready');
  assert.deepEqual(open.map(exit=>exit.id),[id[0]==='N'?'highway':'north-gate']);
  const [exit]=open;
  const closed=map.exits.find(other=>other.openForSpawnSide&&other!==exit);
  assert.equal(raid.exitStatus(closed).label,'本局未开放');
  assert.equal(raid.update(6,closed.position,100),'本局未开放');
  assert.equal(raid.countdown,undefined);
  assert.equal(raid.result,undefined);
  assert.equal(raid.exitStatus(map.exits.find(exit=>exit.id==='service-passage')).label,'维修卡未携带');
  assert.equal(raid.exitStatus(map.exits.find(exit=>exit.id==='lab-lift')).label,'需要开启实验室配电柜');
  const feet=walk(raid.spawn.position,waypoints);
  assert.ok(Math.abs(feet[1]-exit.position[1])<.001);
  raid.update(1,feet,100);
  assert.equal(raid.countdown.exit.id,exit.id);
  raid.update(4,feet,100);
  assert.equal(raid.result.exitId,exit.id);
 }
});

test('lab ramp and factory ramp both have continuous traversable height and return routes',()=>{
 const underground=walk([20.5,0,-2],[[20.5,-22]],'research');
 assert.equal(underground[1],lab.y);
 assert.equal(walk(underground,[[40.5,-132]])[1],researchPad.height);
 const platform=walk([45,0,19],[[45,1]],'plant');
 assert.equal(platform[1],3.2);
 assert.equal(walk(platform,[[140,-16]])[1],0);
 const wharf=walk([-25,0,27],[[-34,27]],'wharf');
 assert.ok(Math.abs(wharf[1]+.8)<.001);
 assert.equal(walk(wharf,[[-120,27]])[1],0);
});

test('the warehouse doorways lead to its loading aisle and ordinary supplies',()=>{
 const mainAisle=walk([-4,0,32],[[-4,18]]);
 const bench=walk(mainAisle,[[-4,8],[-6,7.5]]);
 assert.equal(bench[1],0);
 visible([-21,0,29.3],'yard-ammo');
 visible(at('wharf',[-42.8,-.8,22.1]),'yard-medkit');
 visible(at('wharf',[-37,-.8,-7.8]),'yard-salvage');
 visible(at('plant',[35,0,22.1]),'factory-ammo');
});

test('southern street stays level across the entrances, with grade beginning behind the kerb',()=>{
  for (const x of [-124.5,-122.1,-66,27,innDoorX,124]) {
    for (const z of [95,southernKerb.north-.11,southernKerb.south+.11,155]) {
      const east=map.moveBody([x-5,0,z],10,0,0,radius,height);
      assert.ok(Math.abs(east[0]-x-5)<.001 && Math.abs(east[1])<.001,JSON.stringify({x,z,east}));
      const west=map.moveBody(east,-10,0,0,radius,height);
      assert.ok(Math.abs(west[0]-x+5)<.001 && Math.abs(west[1])<.001,JSON.stringify({x,z,west}));
      const level=map.groundHeight([x,2,z],radius);
      assert.ok(level!==null&&Math.abs(level)<.001,JSON.stringify({x,z,level}));
    }
  }
  const highSide=map.moveBody([-71.4,0,147.25],3,0,0,radius,height);
  assert.ok(highSide[0]<-70,'higher ramp sides must stay solid');
  map.scene.updateMatrixWorld(true);
  for (const z of [southernKerb.north-.24,southernKerb.south+.24]) {
    const hit=new Raycaster(new Vector3(innDoorX,1,z),new Vector3(0,-1,0),0,1.2).intersectObject(map.scene,true)[0];
    assert.ok(hit && Math.abs(hit.point.y)<.05,'rendered road is flush at the approach');
  }
});

test('planted street islands are clear of road lanes and grounded on continuous landings',()=>{
  for (const [x,z,w] of plantedIslands) {
    const footprint={x1:x-w/2,x2:x+w/2,z1:z-1.225,z2:z+1.225};
    assert.ok(!roads.some(r=>footprint.x1<r.x2&&footprint.x2>r.x1&&footprint.z1<r.z2&&footprint.z2>r.z1),JSON.stringify({x,z}));
    const y=terrainHeight(x,z)??0;
    for (const xx of [footprint.x1,footprint.x2]) for (const zz of [footprint.z1,footprint.z2])
      assert.equal(terrainHeight(xx,zz)??0,y,JSON.stringify({x,z,xx,zz}));
  }
});

test('repaired room junctions render a single exposed face at each formerly overlapping surface',()=>{
  map.scene.updateMatrixWorld(true);
  for(const [label,point,axis,side] of [
    ['shop wall',[-71.7764,3.1157,116.88],2,-1],
    ['archive partition',[200.79,11.7684,-146.0449],0,-1],
    ['ship stair post',[-190.3125,4.7933,-72.9875],0,1],
    ['sorting ceiling',[-81.2496,6.32,8.5506],1,-1],
    ['gable fascia',[-22.6642,4.3709,58.5567],2,1],
  ]){
    const origin=new Vector3(...point).setComponent(axis,point[axis]+side*.098);
    const direction=new Vector3().setComponent(axis,-side);
    const hits=new Raycaster(origin,direction,0,.14).intersectObject(map.scene,true);
    assert.equal(hits.filter(hit=>Math.abs(hit.distance-.098)<.00025).length,1,label);
  }
});

test('walkable finishes have no competing top face at the audited floor seams',()=>{
  map.scene.updateMatrixWorld(true);
  const down=new Vector3(0,-1,0);
  const probes=[
    ['residential rug',[-132.88,3.93,127.35]],
    ['archive south wall',[200.51,8.133,-137.75]],
    ['market west path',[-78.147,0.036,106.546]],
    ['market forecourt',[-77.56,0.036,117.875]],
    ['north terrace spur',[-121.076,8.031,-181.53]],
    ['north terrace edge',[-155.2,8,-217.89]],
    ['dock wall',[-144.51,0,-40.026]],
    ['shoreline cap',[-171.84,0,-21.51]],
    ['gangway apron',[-165.457,0.044,-.483]],
    ['drain west bridge seam',[156.825,0,-38.033]],
    ['drain east bridge seam',[166.175,0,-26.033]],
    ['sorting mezzanine support',[-90.423,3.24,15.4217]],
    ...freightHalls.map(([x,z,w,d],i)=>[
      'freight mezzanine '+i,[x+w/2-1.68,3.134,z+d/2-2.65],
    ]),
  ];
  for(const [label,[x,y,z]] of probes){
    const hits=new Raycaster(new Vector3(x,y+.07,z),down,0,.16).intersectObject(map.scene,true);
    assert.ok(hits.length && Math.abs(hits[0].point.y-y)<.045,label+' is covered by its finish');
    const top=hits[0].point.y;
    assert.equal(hits.filter(hit=>top-hit.point.y<.0031).length,1,label+' has one exposed face');
  }
});

test('the logistics buildings separate sorting, office records and outdoor vehicle transfer',()=>{
  const intake=walk([-78,0,-22],[[-78,-11.4],[-84,-11.4]]);
  visible(intake,'transit-tools');
  const scanner=walk(intake,[[-78,-11.4],[-78,-6.6],[-70.9,-6.6]]);
  visible(scanner,'sort-scanner');
  const dispatch=walk(scanner,[[-78,-6.6],[-78,12.9],[-87.2,12.9]]);
  visible(dispatch,'sort-dispatch');
  assert.equal(walk(dispatch,[[-78,12.9],[-78,25.5]])[1],0);
  const sorted=walk([-78,0,-22],[[-78,-12],[-65,-12],[-65,16.8],[-84.95,16.8]]);
  assert.equal(sorted[1],sortingStair.rise);
  assert.equal(worksitePlace(sorted)?.floor,'夹层');
  visible(sorted,'freight-loft-1');
  assert.equal(walk(sorted,[[-65,16.8],[-65,-12],[-78,-12],[-78,-22]])[1],0);

  const reception=walk([12.3,0,-5],[[12.3,-11.3],[8.25,-11.3],[8.25,-12.3],[5.8,-12.3]]);
  visible(reception,'office-reception');
  const archive=walk([12.3,0,-27],[[12.3,-20.9],[5.3,-20.9]]);
  visible(archive,'office-archive');
  assert.equal(walk([12.3,0,-14],[[12.3,-18.9],[16.63,-18.9],[16.63,-22]])[1],0);
  const meeting=walk([12.3,0,-18.9],[[15.16,-18.9],[15.16,-21.32]]);
  assert.equal(walk(meeting,[[15.16,-18.9],[12.3,-18.9]])[1],0,'meeting table keeps its entrance clear');
  assert.equal(walk([12.3,0,-5],[[12.3,-27]])[1],0);
  const duty=walk([12.3,0,-5],[[12.3,-8.6],[18.7,-8.6],[18.7,-20.72],[8.35,-20.72]]);
  assert.equal(duty[1],officeStair.rise);
  assert.equal(worksitePlace(duty)?.floor,'2F');
  visible(duty,'duty-card');
  const staff=walk(duty,[[8.35,-14.05],[5.85,-14.05]]);
  visible(staff,'office-staff');
  assert.equal(walk(duty,[[18.7,-20.72],[18.7,-8.6],[12.3,-8.6],[12.3,-5]])[1],0);
  assert.deepEqual(map.interactions.filter(item=>item.item==='service-card').map(item=>item.id),['duty-card']);

  const transfer=walk([-59,0,-11.55],[[-23,-11.55]]);
  assert.equal(transfer[1],0);
  visible(walk(transfer,[[-31.4,-11.55],[-31.4,-17.10]]),'vehicle-dispatch');
  for(const id of ['vehicle-coil','vehicle-seals']){
    const target=map.interactions.find(item=>item.id===id);
    assert.equal(target.kind,'loose');
    const support=map.blockedDistance(target.position,[0,-1,0],.3);
    assert.ok(support!==null && support<.15,id);
  }
});

test('the industrial workspaces and two drainage bridges connect the plant to the control balcony',()=>{
  visible(walk([90,0,-17.75],[[90,-25.20],[81,-25.20]]),'repair-press');
  visible(walk([149,0,-10],[[130.5,-10],[130.5,-7.15]]),'filter-inspection');
  for(const {minZ,maxZ} of drainCrossings){
    const z=(minZ+maxZ)/2;
    assert.equal(map.blockedDistance([161,2,z],[0,-1,0],3),2);
    assert.equal(walk([150,0,z],[[173.4,z],[150,z]])[1],0);
  }
  const lobby=walk([150,0,-26],[[188.9,-26]]);
  visible(walk(lobby,[[188.9,-32]]),'control-test');
  visible(walk(lobby,[[197.5,-26],[197.5,-31.2]]),'control-panel');
  visible(walk(lobby,[[207.65,-26],[207.65,-31.35],[208.1,-31.35]]),'control-service');
  assert.equal(walk(lobby,[[213,-26]])[1],0);
  const observation=walk(lobby,[[197.5,-26],[197.5,-18.1],[201,-18.1],[201,-32.2],[187.3,-32.2],[187.3,-29.3]]);
  assert.equal(observation[1],controlStair.rise);
  assert.deepEqual(worksitePlace(observation),{id:'control',name:'工业控制中心',floor:'2F'});
  visible(observation,'control-observation');
  assert.equal(walk(observation,[[187.3,-32.2],[201,-32.2],[201,-18.1],[197.5,-18.1],[197.5,-26],[182.5,-26]])[1],0);
  assert.equal(walk([182,0,-90],[[189,-90]])[1],0);
  for(const item of worksiteInteractions)assert.equal(map.interactions.filter(t=>t.id===item.id).length,1);
});

test('every water section blocks entry on foot, by jumping and in flight, with two clear bridges',()=>{
  for(const area of restrictedWater){
    const x=(area.minX+area.maxX)/2,z=(area.minZ+area.maxZ)/2;
    for(const y of [0,1.20,9,40]){
      assert.equal(map.bodyClear([x,y,z],radius,height),false);
      for(const [start,dx,dz] of [
        [[area.minX-1.2,y,z],2.4,0],[[area.maxX+1.2,y,z],-2.4,0],
        [[x,y,area.minZ-1.2],0,2.4],[[x,y,area.maxZ+1.2],0,-2.4],
      ]){
        const p=map.moveBody(start,dx,0,dz,radius,height);
        assert.ok(p[0]<area.minX||p[0]>area.maxX||p[2]<area.minZ||p[2]>area.maxZ,JSON.stringify(p));
      }
    }
    assert.ok(map.blockedDistance([x,8,z],[0,-1,0],12)!==null,'movement restriction adds no overhead ray obstruction');
  }
  for(const {minZ,maxZ} of drainCrossings){
    for(const z of [minZ+.55,(minZ+maxZ)/2,maxZ-.55]){
      assert.equal(walk([153,0,z],[[174,z],[153,z]])[1],0);
    }
  }
  assert.equal(map.bodyClear([135,0,-43],radius,height),false,'equipment platform has a solid foundation');
});

test('sample, power and freight lift are reachable through the actual underground openings',()=>{
 const corridor=walk([20.5,0,-2],[[20.5,-29],[7.2,-29]],'research');
 const sample=walk(corridor,[[27.2,-167.4]]);
 visible(sample,'lab-research');
 const cabinet=walk(sample,[[27.2,-159],[16,-159],[16,-167.6]]);
 const target=map.interactions.find(t=>t.id==='lab-power-panel');
 const eye=[cabinet[0],cabinet[1]+1.65,cabinet[2]];
 const d=target.position.map((v,i)=>v-eye[i]),length=Math.hypot(...d);
 assert.ok(length<2.7);
 assert.equal(map.blockedDistance(eye,d.map(v=>v/length),length-.24),null);
 const elevator=walk(cabinet,[[16,-159],[15.4,-155]]);
 assert.equal(elevator[1],map.exits.find(e=>e.id==='lab-lift').position[1]);
 assert.deepEqual(map.exits.find(e=>e.id==='service-passage').requirements,[{kind:'item',id:'service-card'}]);
 assert.deepEqual(map.exits.find(e=>e.id==='lab-lift').requirements,[{kind:'flag',id:'lab-power'}]);
});

test('factory maintenance aisle gives access to the upper resource bench',()=>{
 const upper=walk([45,0,19],[[45,1],[36.9,1],[36.9,-7.7]],'plant');
 visible(upper,'factory-salvage');
 assert.equal(upper[1],3.2);
 const service=walk([189,0,10],[[175,10],[175,-90],[189,-90]]);
 assert.equal(service[1],0);
});

test('floor, ceiling and ramp rays distinguish underground and surface',()=>{
 const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.01,actual+' != '+expected);
 near(map.blockedDistance(at('research',[6,1.6,-29]),[0,-1,0],10),1.6);
 near(map.blockedDistance(at('research',[11,-3.8,-29]),[0,1,0],10),3.125);
 near(map.blockedDistance(at('research',[20.5,1,-10]),[0,-1,0],10),1+researchPad.height-rampHeight(-140));
 assert.notEqual(map.blockedDistance(at('research',[20.5,-3.8,-28]),[-1,0,0],30),null);
 const wall=map.moveGrounded(at('research',[16,0,-8]),4,0,radius,height);
 assert.ok(wall[0]<36.5);
});

test('seeded mechanical posts remain underground and all initial spawns have breathing room',()=>{
 const another=createFirstMap(42);
 assert.deepEqual(another.enemies,map.enemies);
 const bot=map.enemies.find(e=>e.kind==='security-bot');
 assert.equal(bot.position[1],lab.y);
 assert.ok(map.enemies.filter(e=>e.kind==='infected').length>1);
 for(const spawn of map.spawnPoints)
  for(const enemy of map.enemies)
   assert.ok(Math.hypot(...enemy.position.map((v,i)=>v-spawn.position[i]))>16);
 assert.ok(map.interactions.filter(t=>t.kind==='loot').every(t=>!['rifle','shotgun'].includes(t.item)));
});


test('the district plan spans 400m with two surface approaches to each major district', () => {
 const [south,north]=map.exits.filter(exit=>exit.openForSpawnSide);
 assert.equal(south.position[2]-north.position[2],383);
 const routes = [
  [[-24,0,143],[[-24,95],[-115,95],[-115,27],[-129,27]]],
  [[-24,0,143],[[-24,95],[-4,95],[-4,32],[-4,18]]],
  [[-24,0,143],[[-24,155],[175,155],[175,-10],[149,-10],[149,-60]]],
  [[-24,0,143],[[-24,95],[60,95],[60,-70],[40.5,-70],[40.5,-132]]],
 ];
 for (const [start, route] of routes) walk(start, route);
});

test('cold chain and switchgear buildings have clear entrances and reachable supported search points',()=>{
 const cold=walk([38,0,0],[[38,23],[38,35]]);
 assert.equal(cold[1],3.6);
 for (const [feet,id] of [
  [walk(cold,[[38,43],[34.3,43]]),'cold-chain-intake'],
  [walk(cold,[[38,31.6],[32,31.6],[32,30.7]]),'cold-chain-medical'],
  [walk(cold,[[38,32],[42,32]]),'cold-chain-calibration'],
 ]) visible(feet,id);
 assert.ok(Math.abs(walk(cold,[[38,70]])[1])<.001);
 assert.ok(Math.abs(walk([38,0,70],[[38,0]])[1])<.001);
 const plant=walk([120,0,-57],[[120,-76]]);
 for (const [feet,id] of [
  [walk(plant,[[110.6,-76]]),'switchgear-diagnostics'],
  [walk(plant,[[120,-65],[129.2,-65]]),'switchgear-spares'],
  [walk(plant,[[120,-83],[127.5,-83]]),'switchgear-tools'],
 ]) visible(feet,id);
 walk(plant,[[120,-94]]);
});


test('the dense transfer sample keeps both loading doors, the workshop and its loot accessible',()=>{
 walk([-78,0,35],[[-78,17],[-78,-12],[-78,-25]]);
 walk([-115,0,-42],[[-78,-42],[-78,-25],[-78,30]]);
 walk([-41,0,22],[[-41,8],[-42,4]]);
 visible([-84,0,-11.4],'transit-tools');
 visible([-42,0,4],'workshop-supplies');
});


test('expanded plant and research interiors keep north/south doors and resource worktables reachable',()=>{
 for(const [x,z,d] of [[90,-32,36],[120,-76,30],[7,-113,24]])
  walk([x,0,z+d/2+3],[[x,z],[x,z-d/2-3]]);
 visible([83.6,0,-46.3],'plant-workshop');
 visible([1,0,-121.3],'research-office');
 const edge=map.moveGrounded([227,0,20],5,0,radius,height);
 assert.ok(edge[0]<=228);
});

test('the northern observation and archive facilities connect to the road and each other on foot', () => {
  const observation = walk([80,0,-196], [[80,-149],[80,-142.3]]);
  assert.equal(observation[1], observationPad.height);
  assert.equal(researchAnnexArea(observation), '隔离观察设施');
  assert.equal(researchAnnexArea([80,0,-142.3]), undefined);
  visible(walk(observation, [[80,-140.9],[75.3,-140.9]]), 'observation-intake');
  for (const [x, id] of [[84,'observation-medical'],[93,'quarantine-samples']])
    visible(walk(observation, [[x,-142.3],[x,-137.1]]), id);

  const archive = walk(observation, [[80,-150.1],[195,-150.1]]);
  assert.equal(archive[1], archivePad.height);
  assert.equal(researchAnnexArea(archive), '科研档案中心 · 1F');
  visible(walk(archive, [[193,-150.1],[193,-142.1]]), 'annex-archive-files');
  visible(walk(archive, [[195,-151.5],[207,-151.5],[207,-150.2]]), 'annex-archive-reading');
  visible(walk(archive, [[195,-151.5],[217.4,-151.5],[217.4,-142.8]]), 'annex-archive-server');
  const road = walk(archive, [[195,-151.5],[223.8,-151.5],[223.8,-156.1],[195,-156.1],[195,-198]]);
  assert.equal(road[1], 0);
  assert.equal(walk(road, [[195,-150.1],[80,-150.1],[80,-196]])[1], 0);
  for (const target of researchAnnexInteractions) {
    assert.equal(map.interactions.filter(item => item.id === target.id).length, 1);
    assert.ok(!isLabLevel(target.position));
  }
  for (const id of ['district-infected-2', 'annex-archive-infected']) {
    const { position } = map.enemies.find(enemy => enemy.id === id);
    assert.equal(map.groundHeight(position, radius), position[1]);
    assert.ok(map.bodyClear(position, radius, height), id);
  }
});

test('the playable coastline, tidal walkway and ridge have matching render and collision heights', () => {
  const high = walk([195,0,-198], [[195,-156.1],[216,-156.1],[216,-217.8]]);
  assert.equal(high[1], ridgeCrest.height);
  assert.equal(researchAnnexArea(high), '东北山脊');
  assert.equal(walk(high, [[216,-156.1],[195,-156.1],[195,-198]])[1], 0);

  const low = walk([-160.5,0,62], [[-160.5,77]]);
  assert.equal(low[1], tidalWalk.height);
  assert.equal(high[1] - low[1], 22.5);
  assert.equal(walk(low, [[-160.5,93]])[1], 0);
  assert.equal(walk([-160.5,0,93], [[-160.5,62]])[1], 0);
  assert.equal(map.groundHeight([-171, 1, -204], radius), null);
  assert.equal(map.groundHeight([226, 1, 65], radius), null);
  assert.equal(map.groundHeight([214, 1, 173], radius), null);
  assert.equal(map.blockedDistance([-171,2,-204],[0,-1,0],3), null);
  assert.equal(map.bodyClear([-171,0,-204], radius, height), false);
  assert.equal(map.groundHeight([-162,0,-205], radius), 0);
  const edge = map.moveGrounded([-162,0,-205], -15, 0, radius, height);
  assert.ok(edge[0] > -165 && edge[0] < -164.4, 'the capsule stops against the actual shoreline');

  map.scene.updateMatrixWorld(true);
  function renderedFloor([x, y, z]) {
    const ray = new Raycaster(new Vector3(x,y + 3,z), new Vector3(0,-1,0), 0, 3.1);
    return ray.intersectObject(map.scene, true)[0]?.point.y;
  }
  for (const feet of [high, low, [-162,0,-204]]) {
    assert.ok(Math.abs(renderedFloor(feet) - feet[1]) < .05, 'rendered floor at ' + feet);
  }
  assert.equal(renderedFloor([-171,0,-204]), undefined);
});

test('districts retain alternate approaches from the opposite side of the road network',()=>{
 walk([-115,0,-42],[[-120,-42],[-120,-37],[-129,-37]]);
 walk([-4,0,-12],[[-4,2],[-1,2],[-1,18]]);
 walk([149,0,-70],[[149,-10]]);
 walk([116,0,-56],[[116,-10]]);
 walk([-65,0,-196],[[36,-196],[36,-174],[40.5,-174],[40.5,-152]]);
});

test('the elevated guideway extends through both map boundaries before meeting the hills',()=>{
  map.scene.updateMatrixWorld(true);
  for(const z of [-285,-276,-221,-219,-120,20,155,179,181,235])for(const x of [.1,3.9]) {
    const ray=new Raycaster(new Vector3(x,28,z),new Vector3(0,-1,0),0,18);
    const hit=ray.intersectObject(map.scene,true)[0];
    assert.ok(hit && Math.abs(hit.point.y-11.356)<.003,`rail at ${x}, ${z}`);
  }
  for(const z of [-221,181])assert.equal(map.groundHeight([3.9,11.356,z],radius),null);
});

test('lab threshold has no rendered panel in the traversable opening at eye height', async()=>{
  const {Raycaster,Vector3}=await import('three');
  map.scene.updateMatrixWorld(true);
  for(const x of [38.55,40.5,40.9,42.5]) {
    const origin=[x,lab.y+1.65,-152.5],direction=[0,0,1];
    assert.equal(map.blockedDistance(origin,direction,3),null);
    const ray=new Raycaster(new Vector3(...origin),new Vector3(...direction),0,3);
    assert.equal(ray.intersectObject(map.scene,true).length,0,'rendered obstruction at '+x);
  }
});

test('every search case rests on a support surface and remains level after searching',async()=>{
  const {addSearchContainers}=await import('../src/app/containers.ts');
  const cases=addSearchContainers(map);
  for(const item of map.interactions.filter(item=>item.kind==='loot')){
    const model=map.scene.getObjectByName('container-'+item.id);
    if(item.fixture){
      assert.ok(Math.abs(model.position.y-map.groundHeight([item.fixture[0],item.fixture[1]+.04,item.fixture[2]],.01))<.001,item.id);
    }else{
      const drop=map.blockedDistance(item.position,[0,-1,0],1);
      assert.notEqual(drop,null,'no surface below '+item.id);
      assert.ok(Math.abs(model.position.y+drop-item.position[1])<.001,item.id);
    }
    cases.open(item.id);
    assert.equal(model.rotation.z,0,item.id);
  }
});

test('each signed supply entrance is connected to a public road by a walkable approach',async()=>{
  const {siteApproaches}=await import('../src/world/supplySites.ts');
  const {roads}=await import('../src/world/roads.ts');
  for(const {points,site} of siteApproaches) {
    const [x,z]=points[0];
    assert.ok(roads.some(r=>x>=r.x1 && x<=r.x2 && z>=r.z1 && z<=r.z2),site.id);
    const forward=walk([x,0,z],[...points.slice(1),[site.x,site.z+4]]);
    walk(forward,[...points].reverse());
  }
});

test('arrivals, cargo control and bio transfer platforms can be crossed from either portal',()=>{
  for(const [x,z,depth] of [[-15,130,9],[12,113,10],[24,-84,8]]) {
    const front=z+depth/2+1.5, rear=z-depth/2-1.5;
    for(const offset of [-.95,.95]) walk([x+offset,0,front],[[x+offset,rear],[x+offset,front]]);
  }
});

test('freight court links the transfer shed, supply gate and both sides of the pallet stacks',async()=>{
  const {freightWalk}=await import('../src/world/roads.ts');
  const [start,...lane]=freightWalk;
  walk([start[0],0,start[1]],lane);
  walk([-72,0,95],[[-72,82],[-77,82],[-77,75],[-72,75],[-72,51]]);
  walk([-72,0,95],[[-72,85],[-68,85],[-68,75],[-72,75]]);
});

test('all 43 former street lots have distinct functional replacements and no repeated dispensaries', async () => {
  const {isStreetBuilding,streetPlans}=await import('../src/world/portBlocks.ts');
  const priorLots=Array.from({length:48},(_,id)=>id).filter(id=>![6,7,8,43,44].includes(id));
  const formerDispensaries=[2,4,5,11,15,17,19,24,28,30,31,34,35,38,39];
  assert.deepEqual(streetPlans.map(plan=>plan.id),priorLots);
  assert.equal(streetPlans.filter(plan=>formerDispensaries.includes(plan.id)).length,15);
  assert.deepEqual(map.interactions.filter(target=>target.id.startsWith('room-')||target.id.startsWith('gallery-')).map(target=>target.id),['room-clinic-8']);
  const buildings=streetPlans.filter(isStreetBuilding);
  assert.equal(buildings.length,34);
  assert.equal(streetPlans.length-buildings.length,9);
  assert.equal(new Set(buildings.map(plan=>plan.grid)).size,buildings.length);
  assert.equal(new Set(buildings.map(plan=>plan.roof)).size,5);
  assert.equal(new Set(buildings.map(plan=>plan.grid.replace(/[abc]/g,'#'))).size,26);
  assert.ok(buildings.every(plan=>plan.fittings.length>0));
  assert.equal(map.interactions.filter(target=>target.kind==='loot'&&target.id.startsWith('street-')&&!target.fixture).length,buildings.length*2);
  assert.ok(map.interactions.filter(target=>target.kind==='loot'&&target.id.startsWith('street-')&&target.fixture).length>=34);
  for(const yard of streetPlans.filter(plan=>!isStreetBuilding(plan))){
    assert.equal(walk([yard.x,0,yard.z-yard.depth/2-.56],[[yard.x,yard.z+yard.depth/2+.56]])[1],0,yard.name);
  }
});

test('every new street building has walkable rooms and physically separated search points', async () => {
  const {isStreetBuilding,streetPlans}=await import('../src/world/portBlocks.ts');
  for(const building of streetPlans.filter(isStreetBuilding)){
    const reachable=new Set();
    const queue=[];
    for(const {cell,x,z,nx,nz} of building.entries){
      const outside=[x+nx*.58,0,z+nz*.58];
      assert.ok(map.bodyClear(outside,radius,height),building.name+' entrance apron '+outside);
      const inside=walk(outside,[[cell.x,cell.z]]);
      assert.equal(inside[1],0);
      walk(inside,[[outside[0],outside[2]]]);
      queue.push(cell);
      reachable.add(cell);
    }
    for(const cell of queue)for(const neighbor of building.cells){
      if(reachable.has(neighbor)||Math.abs(cell.col-neighbor.col)+Math.abs(cell.row-neighbor.row)!==1)continue;
      walk([cell.x,0,cell.z],[[neighbor.x,neighbor.z]]);
      reachable.add(neighbor);
      queue.push(neighbor);
    }
    assert.equal(reachable.size,building.cells.length,building.name);
    for(const {room,cell,id} of building.fixtures){
      const feet=[cell.x,0,cell.z];
      assert.ok(map.bodyClear(feet,radius,height),id+' interior clearance');
      assert.ok(map.blockedDistance([cell.x,1.65,cell.z],[0,1,0],4)!==null,id+' ceiling');
      if(room==='a')continue;
      const target=map.interactions.find(item=>item.id===id);
      const [dx,dz]=[target.position[0]-cell.x,target.position[2]-cell.z];
      const scale=Math.min(1,2.2/Math.hypot(dx,dz));
      const standX=target.position[0]-scale*dx,standZ=target.position[2]-scale*dz;
      const stand=walk(feet,[[standX,standZ]]);
      const eye=[stand[0],stand[1]+1.65,stand[2]];
      const delta=target.position.map((v,i)=>v-eye[i]),length=Math.hypot(...delta);
      assert.equal(findInteraction(map,map.interactions,new Set(),eye,delta.map(v=>v/length))?.id,id);
    }
  }
});

test('freight mezzanines allow a round trip on foot to their search cases',()=>{
  function traverse(feet, targets, id){
    for(const [x,z] of targets){
      const steps=Math.ceil(Math.hypot(x-feet[0],z-feet[2])/.07);
      const dx=(x-feet[0])/steps, dz=(z-feet[2])/steps;
      for(let i=0;i<steps;i++)feet=map.moveBody(feet,dx,-.014,dz,radius,height);
      assert.ok(Math.hypot(feet[0]-x,feet[2]-z)<.10,id+' blocked at '+feet);
    }
    return feet;
  }
  function visit(id,points,level){
    const [x,z]=points[0], feet=traverse([x,0,z],points.slice(1),id);
    assert.ok(Math.abs(feet[1]-level)<.1,id+' did not reach its floor');
    const target=map.interactions.find(item=>item.id===id),eye=[feet[0],feet[1]+1.65,feet[2]];
    const delta=target.position.map((v,i)=>v-eye[i]), distance=Math.hypot(...delta);
    assert.equal(findInteraction(map,map.interactions,new Set(),eye,delta.map(v=>v/distance))?.id,id);
    const back=traverse(feet,points.slice(0,-1).reverse(),id);
    assert.ok(Math.abs(back[1])<.10,id+' did not return to street level');
  }
  freightHalls.forEach(([x,z,w,d,i])=>{
    const sx=x+w/2-1.5,low=z-d/2+1.2,bridge=z+d/2-2.1;
    visit('freight-loft-'+i,[[sx,low-.70],[sx,low+7.8],[sx,bridge],[x-w/2+3.38,bridge]],3.12);
  });
});

test('the playable body crosses port, B1 and new district ramp seams in both directions',async()=>{
  const {PerspectiveCamera}=await import('three');
  const {createPlayer}=await import('../src/player/controller.ts');
  for(const [start,end] of [
    [[-135,-.8,27],[-120,0,27]], [[140.5,0,-16],[140.5,3.2,-34]], [[40.5,researchPad.height,-130],[40.5,lab.y,-155]],
    [[26,0,-196],[26,1.8,-212]], [[38,0,0],[38,3.6,35]], [[38,0,70],[38,3.6,35]],
    [[40.5,0,-70],[40.5,researchPad.height,-130]], [[36,0,-196],[36,researchPad.height,-174]],
    [[-122.7,0,95],[-122.7,residentialPad.height,121]],
    [[-122.1,residentialPad.height,residentialSteps.minZ-.85],[-122.1,0,155.4]],
    [[27,0,95],[27,communityPad.height,116]], [[27,0,151],[27,communityPad.height,137]],
    [[123,0,158],[123,transitPad.height,130]], [[123,0,95],[123,transitPad.height,113]],
  ]){
    const player=createPlayer(new PerspectiveCamera(),map,{id:'seam',position:start,yaw:0});
    for(const to of [end,start]){
      player.pose(player.feet,Math.atan2(player.feet[0]-to[0],player.feet[2]-to[2]));
      const limit=Math.ceil(Math.hypot(to[0]-player.feet[0],to[2]-player.feet[2])*60/6.25)+6;
      for(let i=0;i<limit && Math.hypot(player.feet[0]-to[0],player.feet[2]-to[2])>.1;i++)
        player.move(1/60,{forward:1,strafe:0,lookX:0,lookY:0,running:true},false);
      assert.ok(Math.hypot(player.feet[0]-to[0],player.feet[2]-to[2])<.12,JSON.stringify({to,feet:player.feet}));
      assert.ok(Math.abs(player.feet[1]-to[1])<.02);
    }
  }
});

test('the archive second floor has two searchable rooms and an internal round trip',()=>{
  const entry = [195,archivePad.height,-150.1];
  const {x:stairX}=archiveStair;
  const index = walk(entry,[[195,-139.18],[stairX,-139.18],[stairX,-151.52],[190.35,-151.52]]);
  assert.equal(index[1],archiveUpperY);
  assert.equal(researchAnnexArea(index),'科研档案中心 · 2F');
  visible(index,'annex-archive-index');
  const chart = walk(index,[[194.4,-151.52],[194.4,-143.6],[187.9,-143.6]]);
  assert.equal(chart[1],archiveUpperY);
  visible(chart,'annex-archive-chart');
  const back = walk(chart,[[194.4,-143.6],[194.4,-151.52],[stairX,-151.52],[stairX,-139.18],[195,-139.18],[195,-150.1]]);
  assert.equal(back[1],archivePad.height);
  assert.equal(archiveFloor(back),'1F');
  assert.equal(archiveFloor([207,archivePad.height,-150.2]),'1F');
  assert.notEqual(archiveFloor([207,archiveUpperY,-150.2]),'2F');
  const ceiling=map.blockedDistance([190.35,archivePad.height+1.65,-151.52],[0,1,0],3);
  assert.ok(ceiling>1&&ceiling<1.6,'the upper loot is separated from the lower room by the deck');
});

test('the raised cold-chain approach can be climbed from the side onto its true grade', () => {
  for (const z of [9.4, 10.1, 11.6, 12.9, 13.4, 14.25, 15, 16.25]) {
    const ledge = map.climbLedge([25.57, .95, z], [1, 0, 0], radius, height);
    assert.ok(ledge, `roadside retaining edge after a jump at z=${z}`);
    assert.ok(ledge.landing[0] > 26.36);
    assert.ok(Math.abs(ledge.landing[1] - terrainHeight(ledge.landing[0], ledge.landing[2])) < .001);
  }
  assert.equal(map.climbLedge([25.57, .95, 35], [1, 0, 0], radius, height), null);
});

test('open container side walls lead to the real roof when the roof is clear', () => {
  for (const x of [-144.7, -141.3]) {
    const ledge = map.climbLedge([x, .15, 15], [x < -143 ? 1 : -1, 0, 0], radius, height);
    assert.ok(ledge, 'a side panel and the adjacent roof share an accessible top edge');
    assert.ok(Math.abs(ledge.landing[1] - 1.79) < .001);
  }
  assert.equal(map.climbLedge([-144.7, .15, -10], [1, 0, 0], radius, height), null,
    'the bottom of a directly stacked pair has no roof clearance');
});

test('loose shipping containers across the wharf and freight yards can be climbed from all four faces',()=>{
  const containers=[
    [-143,-.8,15],[-135,-.8,15],[-143,-.8,4],[-135,-.8,-1],[-135,-.8,-31],
    [-23,0,23,true],[-18,0,-28],[3,0,26,true],[12,0,26,true],
  ];
  for(const [x,y,z,rotated] of containers)for(const axis of [0,2])for(const side of [-1,1]){
    const feet=[x,y,z];
    const shortSide=rotated?axis===2:axis===0;
    feet[axis]+=side*((shortSide?2.44:6.06)/2+.46);
    const yaw=axis===0?side*Math.PI/2:side>0?0:Math.PI;
    const actor=createPlayer(new PerspectiveCamera(),map,{id:'cargo-audit',position:feet,yaw});
    const step=(jumpPressed=false)=>actor.move(1/60,{strafe:0,forward:0,running:false,lookX:0,lookY:0,jumpPressed},false);
    step(true);for(let i=0;i<5;i++)step();
    step(true);for(let i=0;i<57;i++)step();
    assert.ok(actor.grounded&&Math.abs(actor.feet[1]-(y+2.59))<.001,`${x}, ${z}, axis ${axis}, side ${side}`);
  }
});

test('the seafarers inn grade has continuous side guards with a safe inbound vault', () => {
  for (const [edge, inward] of [[97.8, 1], [103.8, -1]]) {
    const z = 144.38;
    const y = terrainHeight(100.8, z);
    const inside = [edge + inward * 1.2, y, z];
    const towardEdge = [-inward, 0, 0];
    const stopped = map.moveBody(inside, -inward * 2, 0, 0, radius, height);
    assert.ok((stopped[0] - edge) * inward > .36);
    assert.equal(map.climbLedge(inside, towardEdge, radius, height, true), null, 'no landing on the drop side');
    const airborne = [edge - inward * .46, .95, z];
    const ledge = map.climbLedge(airborne, [inward, 0, 0], radius, height);
    assert.ok(ledge && Math.abs(ledge.landing[1] - y) < .001, 'the grade beyond the rail supports the vault');
  }
});

test('the archive staircase glass rail can be grabbed and crossed onto the second floor', () => {
  const x = 198.5, z = -146.5, yaw = 127 * Math.PI / 180;
  const floor = map.groundHeight([x, archiveUpperY - .1, z], radius);
  assert.ok(floor !== null && floor < archiveUpperY);
  const actor = createPlayer(new PerspectiveCamera(), map, { id: 'archive-rail', position: [x, floor, z], yaw });
  const step = (jumpPressed = false) => actor.move(1 / 60,
    { strafe: 0, forward: 0, running: false, lookX: 0, lookY: 0, jumpPressed }, false);
  step(true);
  for (let i = 0; i < 12; i++) step();
  assert.ok(actor.feet[1] > floor + .8);
  step(true);
  assert.ok(actor.climbing, 'the second Space should grab the glass rail');
  for (let i = 0; i < 95; i++) step();
  assert.ok(actor.grounded && !actor.climbing);
  assert.ok(actor.feet[0] < 197.4);
  assert.equal(actor.feet[1], archiveUpperY);
  assert.equal(archiveFloor(actor.feet), '2F');
});

test('stairwell side rails can cross onto their real landings while water and open edges stay guarded', () => {
  const stairs = [
    ['research main building', 28.47, -166.45, -1, researchUpperY],
    ['seafarers inn', 102.97, 120.05, -1, innUpperY],
    ['logistics office', 17.73, -18.05, -1, officeStair.rise],
    ['industrial control center', 200.17, -28.35, -1, controlStair.rise],
    ['weather station west', -149.42, -207.6, -1, observatoryUpperY],
    ['weather station east', -145.58, -207.6, 1, observatoryUpperY],
    ['midship west', -203.42, -9.35, -1, shipLevels.upper],
    ['midship east', -200.58, -9.35, 1, shipLevels.upper],
    ['bow west', -189.77, -83.35, -1, shipLevels.upper],
    ['dispatch office west', -151.42, 48.15, -1, dispatchUpperY],
    ['dispatch office east', -148.58, 48.15, 1, dispatchUpperY],
  ];
  for (const [name, x, z, direction, deck] of stairs) {
    const floor = map.groundHeight([x, deck - .14, z], radius);
    assert.ok(floor !== null && floor < deck, name);
    const ledge = map.climbLedge([x, floor + .93, z], [direction, 0, 0], radius, height);
    assert.equal(ledge?.landing[1], deck, name);
  }
  for (const [name, from, direction] of [
    ['bow narrow side', [-187.03, 4.14, -83.35], [1, 0, 0]],
    ['outer deck above water', [shipDeck.minX + .58, shipLevels.upper, -55], [-1, 0, 0]],
    ['drain channel', [156.42, 0, -37], [1, 0, 0]],
    ['filter basin', [120.54, 0, -5], [1, 0, 0]],
  ]) assert.equal(map.climbLedge(from, direction, radius, height, name !== 'bow narrow side'), null, name);
});

test('north civic interiors connect to the registration office and the glazed observation floor',()=>{
  const customs = walk([-115,8,-179],[[-136,-179],[-136,-183.4]]);
  visible(customs,'north-customs-locker');
  assert.equal(walk(customs,[[-136,-179],[-115,-179]])[1],8);

  const station = walk([-124.9,8,-204],[[-139,-204]]);
  visible(station,'north-observatory-console');
  assert.equal(observatoryFloor(station),'1F');
  const platform = walk(station,[[-132,-204],[-132,-197.14],[-147.5,-197.14],[-147.5,-212],[-141,-212],[-141,-205.7]]);
  assert.equal(platform[1],observatoryUpperY);
  assert.equal(observatoryFloor(platform),'2F');
  visible(platform,'north-observatory-upper');
  const window = walk(platform,[[-141,-212.05],[-151.2,-212.05],[-151.2,-207.05]]);
  const eye = new Vector3(window[0],window[1]+1.65,window[2]);
  map.scene.updateMatrixWorld(true);
  const hits = new Raycaster(eye,new Vector3(-1,0,0),0,3.3).intersectObject(map.scene,true);
  assert.ok(hits.length&&hits.every(({object})=>object.material.transparent),'west sightline passes through glass');
  assert.ok(map.moveBody(window,-4,0,0,radius,height)[0]>-153,'the window still stops the player');
  const back=walk(window,[[-151.2,-212.05],[-147.5,-212.05],[-147.5,-197.14],[-132,-197.14],[-132,-204],[-124.9,-204]]);
  assert.equal(back[1],8);
});

test('southern terraces connect both arterials and offer distinct, searchable public interiors',()=>{
 const home=walk([-122.7,0,95],[[-122.7,123],[-122.7,139.4],[-124.4,139.4],[-124.4,147.5]]);
 assert.equal(home[1],residentialPad.height);
 assert.ok(Math.abs(walk(home,[[-124.4,139.4],[-122.1,139.4],[-122.1,155.4]])[1])<.02);
 for(const [i,{z}] of houses.entries()){
   const lower=walk(home,[[-124.4,z],[-133.9,z]]);
   visible(lower,`residential-${i}-ground`);
   const upper=walk(lower,[[-130.2,z],[-130.2,z-3],[-142.88,z-3],[-142.88,z],[-139,z]]);
   assert.ok(Math.abs(upper[1]-residentialPad.height-3.2)<.01);
   visible(upper,`residential-${i}-upper`);
   assert.equal(walk(upper,[[-142.88,z],[-142.88,z-3],[-130.2,z-3],[-130.2,z],[-124.4,z]])[1],residentialPad.height);
 }

 const court=walk([27,0,152],[[27,136],[27,122.15]]);
 assert.equal(court[1],communityPad.height);
 visible(walk(court,[[45.4,122.15]]),'community-medical');
 visible(walk(court,[[27,128.6],[36.35,128.6]]),'community-reception');
 visible(walk(court,[[27,128.6],[34.5,128.6],[34.5,127.5],[47.5,127.5],[47.5,128.3]]),'community-activity');
 assert.ok(Math.abs(walk(court,[[27,95]])[1])<.02);

 const station=walk([123,0,158],[[123,122]]);
 assert.equal(station[1],transitPad.height);
 visible(walk(station,[[136,122],[136,117.75]]),'transit-dispatch');
 visible(walk(station,[[143.5,122],[143.5,125.95]]),'transit-luggage');
 visible(walk(station,[[160.2,122],[160.2,120.5]]),'transit-catering');
 const ceiling=map.blockedDistance([156.4,transitPad.height+2.8,125.6],[0,1,0],1.25);
 assert.ok(ceiling!==null&&ceiling<.7,'cafe walls meet a solid ceiling');
 const cafeWindow=new Raycaster(new Vector3(155.91,transitPad.height+1.89,130),new Vector3(0,0,-1),0,1.2)
   .intersectObject(map.scene,true)[0];
 assert.ok(cafeWindow?.object.material.transparent,'cafe window is visible from both sides');
 assert.ok(map.blockedDistance([155.91,transitPad.height+1.89,130],[0,0,-1],1.2)!==null);
 assert.ok(Math.abs(walk(station,[[123,95]])[1])<.02);
 const raid=createRaid('south-cases',42,map);
 for(const {id} of southInteractions) assert.ok(raid.containers.has(id),id);
 for(const enemy of map.enemies.filter(enemy=>['community-infected','transit-infected'].includes(enemy.id))){
   assert.equal(map.bodyClear(enemy.position,.36,1.8),true,enemy.id);
   assert.equal(map.groundHeight(enemy.position,.36),enemy.position[1],enemy.id);
 }
});

test('market stores, the single pharmacy and parking have continuous approaches and reachable cases',async()=>{
 const {marketShops}=await import('../src/world/marketPlan.ts');
 for(const shop of marketShops){
   const x=(shop.minX+shop.entryX-1.2)/2, origin=new Vector3(x,1.54,shop.maxZ+.75);
   const first=new Raycaster(origin,new Vector3(0,0,-1),0,1).intersectObject(map.scene,true)[0];
   assert.ok(first?.object.material.transparent,`${shop.label} has a real storefront opening`);
   assert.ok(map.blockedDistance(origin.toArray(),[0,0,-1],1)!==null,'storefront glass has collision');
 }
 const court=walk([-79.5,0,95],[[-79.5,119.4],[-66,119.4]]);
 assert.equal(marketArea(court),'生活商街');
 for(const [route,id] of [
  [[[-74,119.4],[-74,112.15]],'market-convenience'],
  [[[-67.2,119.4],[-67.2,114.25]],'market-hardware'],
  [[[-60.2,119.4],[-60.2,112.75]],'market-kitchen'],
 ]) visible(walk(court,route),id);
 const street=walk(court,[[-60.2,119.4],[-60.2,120.55],[-60.2,119.4],[-79.5,119.4],[-79.5,95]]);
 assert.equal(street[1],0,'frontage seating leaves a continuous path');
 const clinic=walk(court,[[-66,137.0]]);
 assert.equal(clinic[1],pharmacyPad.height);
 visible(walk(clinic,[[-70.45,137.0],[-71.2,137.0]]),'room-clinic-8');
 visible(walk(clinic,[[-66,133.6],[-63.4,133.6]]),'pharmacy-cold');
 visible(walk(clinic,[[-66,141.15],[-62.6,141.15]]),'pharmacy-treatment');
 assert.ok(map.bodyClear([-63.8,pharmacyPad.height,141.15],.36,1.8),'treatment entrance stays open');
 assert.ok(map.blockedDistance([-68.7,pharmacyPad.height+.81,134.4],[-1,0,0],.7)!==null,
   'retail shelves keep physical collision across their outer ledges');
 assert.equal(map.interactions.filter(i=>i.label.startsWith('极光药局')).length,1);
 assert.equal(map.interactions.filter(i=>i.id==='room-clinic-8').length,1);

 const parking=walk([198,0,95],[[198,127]]);
 assert.equal(parking[1],parkingPad.height);
 visible(walk(parking,[[198,136],[203.6,136]]),'parking-charge');
 visible(walk(parking,[[198,142.96],[187.8,142.96],[187.8,139.5]]),'parking-booth');
 for(const {id,position} of marketInteractions){
   const support=map.blockedDistance(position,[0,-1,0],1);
   assert.ok(support!==null&&support<.10,id);
 }

 const {PerspectiveCamera}=await import('three');
 const {createPlayer}=await import('../src/player/controller.ts');
 for(const [start,ends] of [
  [[-66,0,155.8],[[-66,pharmacyPad.height,138],[-66,0,120]]],
  [[198,0,95],[[198,parkingPad.height,127],[198,0,155]]],
 ]){
   const player=createPlayer(new PerspectiveCamera(),map,{id:'market-route',position:start,yaw:0});
   for(const destination of [...ends,ends[0],start]){
     const [x,y,z]=destination, [px,,pz]=player.feet;
     player.pose(player.feet,Math.atan2(px-x,pz-z));
     const frames=Math.ceil(Math.hypot(px-x,pz-z)*10)+20;
     for(let i=0;i<frames&&Math.hypot(player.feet[0]-x,player.feet[2]-z)>.14;i++)
       player.move(1/60,{forward:1,strafe:0,lookX:0,lookY:0,running:true},false);
     assert.ok(Math.hypot(player.feet[0]-x,player.feet[2]-z)<.15&&Math.abs(player.feet[1]-y)<.025,
       JSON.stringify({destination,feet:player.feet}));
   }
 }
});

test('the main research building has an accessible second floor and a separate B1 projection', () => {
 const entry=walk([24,researchPad.height,-147],[[24,-155],[24,-157.8]]);
 assert.equal(researchBuildingFloor(entry),'1F');
 visible(walk(entry,[[18.4,-158.1]]),'research-intake');
 visible(walk(entry,[[30.7,-156.1]]),'research-bench');
 const top=walk(entry,[[29.8,-157.8],[29.8,-169.5],[22.4,-169.5],[22.4,-166.5]]);
 assert.equal(researchBuildingFloor(top),'2F');
 assert.equal(top[1],researchUpperY);
 visible(top,'research-upper');
 assert.equal(walk(top,[[29.8,-169.5],[29.8,-157.8],[24,-157.8],[24,-147]])[1],researchPad.height);
 for (const y of [lab.y,researchPad.height,researchUpperY]) {
   const feet=[labLift[0],y,labLift[2]];
   assert.equal(isLabLevel(feet),y===lab.y);
   assert.ok(Math.abs(map.groundHeight(feet,radius)-y)<.01);
 }
 const raid=createRaid('raised-lift',42,map);
 raid.interact('lab-power-panel');
 raid.update(12,[labLift[0],researchPad.height,labLift[2]],100);
 assert.equal(raid.result,undefined);
 raid.interact('lab-power-panel');
 raid.update(12,labLift,100);
 assert.equal(raid.result.exitId,'lab-lift');
});

test('seafarers inn connects its approach ramps, stair and three distinct guest rooms',async()=>{
 const lobby=walk([innDoorX,0,155],[[innDoorX,129.5]]);
 assert.equal(lobby[1],innPad.height);
 assert.equal(innArea(lobby),'海员旅馆 · 1F');
 visible(walk(lobby,[[93.4,130.23]]),'inn-reception');
 visible(walk(lobby,[[innDoorX,122.1],[89.65,122.1]]),'inn-linen');
 visible(walk(lobby,[[innDoorX,116.7],[90.05,116.7]]),'inn-luggage');
 assert.ok(Math.abs(walk(lobby,[[innDoorX,95]])[1])<.001);
 const upper=walk(lobby,[[innStair.x,129.5],[innStair.x,115.7],[99.1,115.7]]);
 assert.equal(upper[1],innUpperY);
 assert.equal(innFloor(upper),'2F');
 for(const [z,id] of [[117.1,'inn-crew'],[124.4,'inn-twin'],[132.4,'inn-corner']]){
   visible(walk(upper,[[99.1,z],[90.75,z]]),id);
 }
 const downstairs=walk(upper,[[innStair.x,115.7],[innStair.x,129.5],[innDoorX,129.5]]);
 assert.equal(downstairs[1],innPad.height);
 assert.ok(Math.abs(walk(downstairs,[[innDoorX,155]])[1])<.001);

 const raid=createRaid('inn-layout',42,map);
 for(const {id,position} of innInteractions){
   assert.ok(raid.containers.has(id),id);
   const hit=map.blockedDistance(position,[0,-1,0],.10);
   assert.ok(hit!==null&&hit<.10,id);
 }
 const ceiling=map.blockedDistance([88.6,innPad.height+1.65,117.1],[0,1,0],3);
 assert.ok(ceiling!==null&&ceiling<2.1);
 map.scene.updateMatrixWorld(true);
 const direction=new Vector3(-1,0,0);
 for(const level of [innPad.height,innUpperY]){
   const out=new Vector3(innBuilding.maxX+1,level+.91,innBuilding.maxZ+.93);
   assert.equal(new Raycaster(out,direction,0,2).intersectObject(map.scene,true).length,0,'sills end before the wall corner');
   const through=new Vector3(innBuilding.maxX+.8,level+1.63,132.66);
   const pane=new Raycaster(through,direction,0,1.1).intersectObject(map.scene,true)[0]?.object;
   assert.ok(pane?.material.transparent,'wall has an actual transparent opening');
   assert.ok(map.blockedDistance(through.toArray(),[-1,0,0],1.1)!==null,'glass still stops passage');
 }
 const guard=map.enemies.find(enemy=>enemy.id==='inn-infected');
 assert.ok(map.bodyClear(guard.position,radius,height));
 assert.equal(map.groundHeight(guard.position,radius),innPad.height);

 const {PerspectiveCamera}=await import('three');
 const {createPlayer}=await import('../src/player/controller.ts');
 const start=[innDoorX,0,155];
 const player=createPlayer(new PerspectiveCamera(),map,{id:'inn-test',position:start,yaw:0});
 for(const [x,y,z] of [[innDoorX,innPad.height,130],[innStair.x,innPad.height,130],
   [innStair.x,innUpperY,115.7],[innStair.x,innPad.height,130],[innDoorX,innPad.height,130],
   [innDoorX,0,95],[innDoorX,innPad.height,130],start]){
   const [px,,pz]=player.feet;
   player.pose(player.feet,Math.atan2(px-x,pz-z));
   const frames=Math.ceil(Math.hypot(px-x,pz-z)*11)+15;
   for(let i=0;i<frames&&Math.hypot(player.feet[0]-x,player.feet[2]-z)>.14;i++)
     player.move(1/60,{forward:1,strafe:0,lookX:0,lookY:0,running:true},false);
   assert.ok(Math.hypot(player.feet[0]-x,player.feet[2]-z)<.15&&Math.abs(player.feet[1]-y)<.03,
     JSON.stringify({goal:[x,y,z],feet:player.feet}));
 }
});
