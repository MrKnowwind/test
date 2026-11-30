import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { itemSpecs } from '../src/raid/catalog.ts';
import { itemDescriptions } from '../src/raid/itemDescriptions.ts';
import { shipLevels } from '../src/world/harborPlan.ts';
import { movement as speeds } from '../src/player/controller.ts';
import { districtRoutes } from './fixtures/district-routes.mjs';
import { lab, labLift, researchPad, researchUpperY } from '../src/world/researchPlan.ts';
import { communityPad, residentialPad, transitPad } from '../src/world/southPlan.ts';
import { parkingPad, pharmacyPad } from '../src/world/marketPlan.ts';
import { innDoorX, innPad, innStair, innUpperY } from '../src/world/innPlan.ts';
import { archivePad, archiveStair, archiveUpperY, observationPad, ridgeCrest } from '../src/world/researchAnnexPlan.ts';
import { dispatchUpperY } from '../src/world/harborPlan.ts';
import { northTerrace, observatoryUpperY, tidalWalk } from '../src/world/terrainPlan.ts';
import { isStreetBuilding, streetPlans } from '../src/world/portBlocks.ts';
import { fixturePosition } from '../src/world/shopRooms.ts';
import { controlStair, officeStair, sortingStair } from '../src/world/worksitePlan.ts';

const root = path.resolve(process.argv[2] ?? 'dist');
const output = path.resolve(process.argv[3] ?? 'test-results/field-pass');
const cases = new Set((process.argv[4] ?? 'districts,bags,movement,exits,service,routes,controls,feel').split(','));
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 896, height: 504 }, deviceScaleFactor: 1 });
const errors = [], report = {};
page.on('pageerror', e => errors.push(e.message));
await page.route('http://127.0.0.1:4173/**', async route => {
  const file = new URL(route.request().url()).pathname.slice(1) || 'index.html';
  await route.fulfill({ body: await readFile(path.join(root,file)),
    contentType: file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
});
// Drive the production animation loop at 60 Hz. Render every frame used as evidence;
// stepping between captures skips rasterization to avoid timing bias on software WebGL.
await page.addInitScript(fixedRoutes => {
  if (fixedRoutes) window.addEventListener('mousemove', event => event.stopPropagation(), true);
  const liveUI = new URL(location.href).searchParams.has('liveUI');
  const nativeFrame = window.requestAnimationFrame.bind(window);
  let queue = new Map(), id = 0, time;
  if (!liveUI) window.requestAnimationFrame = callback => { queue.set(++id,callback); return id; };
  if (!liveUI) window.cancelAnimationFrame = key => queue.delete(key);
  let painting = true;
  for (const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
    const draw = WebGL2RenderingContext.prototype[key];
    WebGL2RenderingContext.prototype[key] = function(...args) { if (painting) return draw.apply(this,args); };
  }
  window.advanceRaid = (count, paint, interval = 1000/60) => {
    if (liveUI) {
      painting = paint;
      return new Promise(resolve => {
        let left = Math.max(3,count);
        const next = () => --left ? nativeFrame(next) : resolve();
        nativeFrame(next);
      });
    }
    time ??= performance.now();
    for(let i=0;i<count;i++) {
      painting = paint && i===count-1;
      const frame = queue; queue = new Map(); time += interval;
      for(const cb of frame.values()) cb(time);
    }
    painting = true;
  };
}, ['research','south','market','inn','loadout','interiors','annex','civic','customs-floor','floor-finishes','terrain','street','worksites'].some(name=>cases.has(name)));
const tick = (n=2, paint=false) => page.evaluate(([n,paint]) => window.advanceRaid(n,paint),[n,paint]);
const state = () => page.evaluate(() => {
  const {feet,stance,climb,eye,countdown,result,flags,weapon,locked,backpack,items,spawn,fov,speed,grounded,health} = window.raidQA.state();
  return {feet,stance,climb,eye,countdown,result,flags,weapon,locked,backpack,items,spawn,fov,speed,grounded,health};
});
const pose = (feet,yaw=0,pitch=0) => page.evaluate(([p,y,t]) => window.raidQA.pose(p,y,t),[feet,yaw,pitch]);
const press = async key => { await page.keyboard.press(key); await tick(); };
const click = selector => page.locator(selector).click({force:true});
async function quality(value) {
  await click('#settings-open'); await page.selectOption('#quality', value); await click('#settings-close');
}
const capture = async (name, quality=80) => {
  await tick(1,true);
  await page.screenshot({path:path.join(output,name+'.jpg'),quality,timeout:60000});
};
async function start(seed=42, liveUI=false, beforeDeploy) {
  await page.goto('http://127.0.0.1:4173/?qa=1&seed='+seed+(liveUI?'&liveUI=1':''),{timeout:90000});
  await page.locator('#primary:enabled').waitFor({timeout:90000});
  await quality('balanced');
  if(beforeDeploy) await beforeDeploy();
  await page.locator('#primary').click();
  try {
    await page.waitForFunction(()=>raidQA.state().locked,undefined,{polling:10});
  } catch(error) {
    const diagnostics=await page.evaluate(()=>({
      mode:document.getElementById('overlay').dataset.mode,
      message:document.getElementById('error').textContent,
      pointerLock:!!document.pointerLockElement,
    }));
    throw new Error('Deployment did not capture the mouse '+JSON.stringify(diagnostics),{cause:error});
  }
  await tick();
}
async function resume() {
  await click('#primary');await page.waitForFunction(()=>raidQA.state().locked && document.querySelector('#overlay').hidden,undefined,{polling:10});await tick();
}
async function practice() {
  await press('Escape');await click('#creative-toggle');
  if(await page.locator('#creative-flight').isChecked()) await click('#creative-flight');
  await resume();
}
async function closeBag() {
  await page.waitForFunction(()=>!document.pointerLockElement,undefined,{polling:15});
  await page.keyboard.press('Tab');
  try {await page.waitForFunction(()=>raidQA.state().locked,undefined,{polling:15,timeout:5000});}
  catch(error){
    if(await page.locator('#overlay').isVisible()) await resume();
    else {await page.screenshot({path:path.join(output,'bag-return.jpg')}); throw error;}
  }
  await tick();
}
async function districts() {
  await start();await practice();
  const views=[
    ['wharf',[-127,0,26],.85,.12],['warehouse-front',[-4,0,39],0,.12],
    ['warehouse-table',[-9,0,3.2],.52,-.11],['plant',[140.5,0,-10],0,.14],
    ['research',[40.5,researchPad.height,-129],0,.06],['exit',[26,0,164],Math.PI,-.15],
  ];
  for(const [name,p,y,t] of views){await pose(p,y,t);await tick(12);await capture(name);}
  report.viewpoints=views;
}
async function bags() {
  await start(42,true);await practice();
  report.bags=[];
  for(const [i,pack] of ['none','daypack','repairpack','alpine','longpack'].entries()){
    if(pack!=='none'){
      await pose([-100-i*9,0,155],0,-1.03);
      await press('Escape');
      await page.selectOption('#creative-item',pack); await click('#creative-drop'); await resume();
      await page.waitForFunction(()=>document.querySelector('#prompt').textContent.includes('查看'),undefined,{polling:25,timeout:5000});
      await press('f');await click('button.pack-source');await page.getByRole('button',{name:'装备此包'}).click({force:true,timeout:5000});
      const confirm=page.getByRole('button',{name:'确认装备'});
      if(await confirm.isVisible())await confirm.click({force:true});
    }else await press('Tab');
    await page.locator('#backpack-panel:not([hidden])').waitFor({timeout:4000});
    for(const [w,h] of [[1280,720],[1920,1080]]){
      await page.setViewportSize({width:w,height:h});await tick(1);
      const rect=await page.evaluate(()=>{
        const box=el=>{const r=el.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round);};
        return {grids:Object.fromEntries([...document.querySelectorAll('#carry-grids .section-grid')].map(g=>[g.dataset.section,box(g)])),
          discard:box(document.querySelector('#drop-zone')),source:box(document.querySelector('.bag-container'))};
      });
      const g=rect.grids;
      assert.equal(Object.keys(g).length,({none:3,daypack:4,repairpack:5,alpine:7,longpack:6})[pack],JSON.stringify({pack,w,rect}));
      for(const r of Object.values(g)){assert.ok(r[0]>=0 && r[1]>=0 && r[2]<=rect.discard[0] && r[3]<=h,JSON.stringify({pack,w,rect}));}
      if(g.side)assert.ok(g.side[0]>=g.main[2]);
      if(g.l)assert.ok(g.l[2]<=g.main[0] && g.r[0]>=g.main[2]);
      if(g.top)assert.ok(g.top[3]<=g.main[1] && Math.abs(g.top[0]-g.main[0])<=1);
      if(pack==='alpine' || pack==='longpack')await capture('bag-'+pack+'-'+w);
      report.bags.push({pack,w,h,rect});
    }
    await closeBag();
    await page.setViewportSize({width:896,height:504});
  }
}
async function movement() {
  await start();await practice();
  const frames=path.join(output,'motion');await mkdir(frames,{recursive:true});
  let index=0;report.motion=[];
  const record=async n=>{for(let i=0;i<n;i++){await tick(3);await capture('motion/'+String(index++).padStart(3,'0'),77);
    const s=await state();report.motion.push({i:index-1,stance:s.stance,h:s.eye[1]-s.feet[1],p:s.climb?.progress,feet:s.feet});}};
  await pose([-11.1,0,1.70],0,-.07);await record(2);await press('c');await record(4);
  await page.keyboard.down('w');await record(23);await page.keyboard.up('w');
  await press('c');await record(2);
  await page.keyboard.down('w');await record(6);await page.keyboard.up('w');await record(3);
  assert.equal((await state()).stance,'stand');
  await pose([-4,0,19],0,-.04);await page.keyboard.down('Shift');await page.keyboard.down('w');await record(5);
  await press('c');await record(10);await page.keyboard.up('Shift');await page.keyboard.up('w');await record(3);
  await pose([-38,0,123.85],0,-.12);await record(2);await press('Space');await record(2);
  await press('Space');await record(12);
  assert.ok(report.motion.some(s=>s.stance==='slide'));assert.ok(report.motion.some(s=>s.stance==='climb'));
}
async function feel() {
  await start(42); await practice();
  const runUp = async () => {
    await pose([-110,0,155],-Math.PI/2);
    await page.keyboard.down('Shift'); await page.keyboard.down('w'); await tick(24);
    const run = await state();
    assert.ok(run.speed > 7.4 && run.fov > 64, JSON.stringify(run));
    return run;
  };
  const run = await runUp();
  await press('c'); await tick(6); await capture('feel-slide');
  await page.keyboard.up('w'); await page.keyboard.up('Shift');
  let slideEnd = await state();
  for (let i=0; i<25 && slideEnd.stance==='slide'; i++) { await tick(3); slideEnd = await state(); }
  const slideDistance = slideEnd.feet[0]-run.feet[0];
  assert.ok(slideDistance > 5.5 && slideDistance < 7, JSON.stringify(slideEnd));
  await runUp(); await press('c');
  await page.keyboard.up('w'); await page.keyboard.up('Shift');
  const launch = await state();
  await press('Space'); await tick(12); await capture('feel-slide-jump');
  let landed = await state();
  for (let i=0; i<25 && !landed.grounded; i++) { await tick(3); landed=await state(); }
  const jumpDistance = landed.feet[0]-launch.feet[0];
  assert.ok(landed.grounded && jumpDistance > 6 && jumpDistance < 7.5, JSON.stringify(landed));

  await start(42);
  const enemy = () => page.evaluate(() => raidQA.state().enemies.find(e=>e.id==='infected-7'));
  const before = await enemy();
  await pose([128,0,-3],0);
  await tick(45); const chasing = await enemy();
  const chaseDistance = Math.hypot(chasing.position[0]-before.position[0],chasing.position[2]-before.position[2]);
  assert.equal(chasing.intent,'chase');
  assert.ok(chaseDistance > 3.5 && chaseDistance < 4.5, JSON.stringify(chasing));
  assert.equal((await state()).health,100);
  await capture('feel-chase');
  let warning = await enemy();
  for(let i=0;i<45 && warning.action!=='windup';i++){await tick(1);warning=await enemy();}
  assert.equal(warning.action,'windup');
  assert.equal((await state()).health,100);
  await capture('feel-warning');
  report.feel = { sprintSpeed: run.speed, sprintFov:run.fov, slideDistance, jumpDistance, chaseDistance, warning:warning.action };
}
async function exits() {
  // Isolate exit timing and floor checks from the revised PvE pressure.
  await start(2);await practice();await pose([26,0,171]);await tick(72);
  assert.ok((await state()).countdown.remaining<4);await pose([26,0,166]);await tick();assert.ok(!(await state()).countdown);
  await pose([189,0,-90]);await tick();assert.ok(!(await state()).countdown);
  await pose(labLift);await tick();assert.ok(!(await state()).countdown);
  await pose([16,lab.y,-166.7],0,-.16);await press('f');assert.ok((await state()).flags.includes('lab-power'));
  await pose([labLift[0],researchPad.height,labLift[2]]);await tick(730);assert.ok(!(await state()).result && !(await state()).countdown);
  await pose([16,lab.y,-166.7],0,-.16);await press('f');await pose(labLift);
  await tick(360);await capture('lift-countdown');await tick(370);assert.equal((await state()).result?.exitId,'lab-lift');
  report.exits='Practice mode: automatic road entry and exit, missing card, locked lift, wrong-floor departure, recall and successful B1 extraction.';
}
async function service() {
  await start();
  const [x,y,z] = await page.evaluate(() => raidQA.state().interactions.find(t=>t.id==='duty-card').position);
  await pose([x,y-1.12,z+1.50],0,-.34);await tick();await press('f');await tick(300);
  const card=page.locator('.source-item.revealed').filter({has:page.locator('[alt="维修卡"]')});
  const item=page.getByRole('button',{name:'维修卡',exact:true});
  if(await item.count())await item.click({modifiers:['Shift'],force:true});
  else await card.click({modifiers:['Shift'],force:true,timeout:2500});
  await closeBag();assert.equal((await state()).items['service-card'],1);
  await pose([189,0,-90]);await tick(24);assert.ok((await state()).countdown);
  await press('Tab');
  const entry=(await state()).backpack.find(x=>x.item==='service-card');
  await page.locator('[data-entry="'+entry.id+'"]').click({force:true});
  await press('Delete');await tick(2);assert.ok(!(await state()).countdown);
  await closeBag();
  const drop = await page.evaluate(() => raidQA.state().interactions.find(t=>t.id.startsWith('drop-') && t.item==='service-card'));
  assert.ok(drop, 'the discarded card must exist on the ground');
  const feet=(await state()).feet, [dropX,dropY,dropZ]=drop.position;
  await pose(feet,Math.atan2(feet[0]-dropX,feet[2]-dropZ),Math.atan2(dropY-feet[1]-1.65,Math.hypot(dropX-feet[0],dropZ-feet[2])));
  await tick();await press('f');
  const recovered = await state();
  assert.equal(recovered.items['service-card'],1,JSON.stringify({feet,drop,recovered,prompt:await page.locator('#prompt').textContent()}));
  await tick(310);const result=(await state()).result;
  assert.equal(result.exitId,'service-passage');
  assert.equal(result.items['service-card'],1);
  report.service='Carried card was searched, quick-transferred, dropped during countdown, recovered, then extracted.';
}
async function controls() {
  await start(42); await practice();
  await pose([-4,0,20]);
  await page.mouse.down({button:'right'}); await tick(22);
  assert.ok((await state()).weapon.aiming); await page.mouse.up({button:'right'}); await tick(8);
  await page.keyboard.down('Shift'); await page.keyboard.down('w'); await tick(14); await press('c');
  assert.equal((await state()).stance,'slide');
  const loaded=(await state()).weapon.loaded;
  await page.mouse.click(448,252); await press('r'); await press('Tab');
  assert.ok(await page.locator('#backpack-panel').isHidden());
  assert.equal((await state()).weapon.loaded,loaded); assert.equal((await state()).weapon.action,'ready');
  await page.keyboard.up('Shift'); await page.keyboard.up('w'); await press('Escape');
  await page.locator('#overlay:not([hidden]) #primary:visible').waitFor({timeout:4000});
  assert.notEqual((await state()).stance,'slide'); await resume();
  await press('Digit4'); assert.equal((await state()).weapon.id,'knife',JSON.stringify(await state()));
  await press('Digit3'); assert.equal((await state()).weapon.id,'pistol');
  await pose([-110,0,155]); // clear air above the public road
  await press('Escape'); await page.locator('#creative-flight:visible').check(); await quality('high'); await resume();
  const y=(await state()).feet[1]; await page.keyboard.down('Space'); await tick(20); await page.keyboard.up('Space');
  assert.ok((await state()).feet[1]>y+1.1,JSON.stringify({y,after:await state()})); await press('c'); assert.equal((await state()).stance,'stand');
  await tick(1,true);
  report.controls='ADS, slide blocks fire/reload/bag, pause interrupts movement, pistol/knife switching and creative flight at High.';
}
async function routes() {
  report.routes = [];
  const paths = [
    {seed:2, spawn:'N-A', name:'西北台地至南部公路', points:districtRoutes[0].waypoints},
    {seed:0, start:[149,0,83], name:'东侧至物流办公楼卡位和维修口', points:[[149,95],[-4,95],[-4,-6.12],[12.3,-6.12],[12.3,-8.45],[18.7,-8.45],[18.7,-20.90],[8.35,-20.90],[18.7,-20.90],[18.7,-8.45],[12.3,-8.45],[12.3,-6.12],[-4,-6.12],[-4,95],[175,95],[175,-90],[189,-90]]},
    {seed:5, start:[-138,-.8,24], name:'西侧码头经仓储至厂区平台', points:[[-129,24],[-129,27],[-120,27],[-4,27],[-4,15],[-4,27],[-4,95],[149,95],[149,-16],[140.5,-16],[140.5,-34]]},
    {seed:32, start:[40.5,researchPad.height,-130], name:'研究坡道至样本柜、配电柜和货梯', points:[[40.5,-159],[27.2,-159],[27.2,-167.4],[27.2,-159],[16,-159],[16,-167.6],[16,-159],[15.4,-155]]},
  ];
  for (const route of paths) {
    await start(route.seed);
    await practice();
    if (route.start) await pose(route.start);
    else assert.equal((await state()).spawn.id,route.spawn);
    let ticks = 0;
    for (const [x,z] of route.points) {
      const { feet } = await state();
      await pose(feet,Math.atan2(feet[0]-x,feet[2]-z)); // turn in place
      await page.keyboard.down('Shift'); await page.keyboard.down('w');
      // Account for acceleration from rest, then check the actual approach in single steps.
      const distance=Math.hypot(feet[0]-x,feet[2]-z);
      const frames=Math.max(0,Math.floor((distance-1)*60/speeds.sprint));
      if(frames) {await tick(frames);ticks+=frames;}
      for(let i=0;i<24;i++){
        const current=(await state()).feet;
        if(Math.hypot(current[0]-x,current[2]-z)<.13)break;
        await tick(1);ticks++;
      }
      await page.keyboard.up('w'); await page.keyboard.up('Shift');
      const end = (await state()).feet;
      assert.ok(Math.hypot(end[0]-x,end[2]-z)<.2,JSON.stringify({route:route.name,target:[x,z],end}));
    }
    report.routes.push({seed:route.seed,route:route.name,seconds:ticks/60,end:(await state()).feet});
    if(route.seed===2) {
      await tick(310);assert.equal((await state()).result?.exitId,'highway');
    }
  }
}

async function walkRoute(points) {
  for (const [x,z] of points) {
    const {feet}=await state();
    await pose(feet,Math.atan2(feet[0]-x,feet[2]-z));
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    try {
      const progress=await page.evaluate(([x,z])=>{
        let feet=raidQA.state().feet;
        const distance=()=>Math.hypot(feet[0]-x,feet[2]-z);
        const frames=Math.ceil(distance()/.3)+60;
        let stuck=0;
        for(let i=0;i<frames && stuck<10 && distance()>.21;i++){
          const before=distance();
          advanceRaid(1,false,before>2?100:1000/60);
          feet=raidQA.state().feet;
          stuck=before-distance()<.002?stuck+1:0;
        }
        return {feet,distance:distance()};
      },[x,z]);
      assert.ok(progress.distance<=.21,JSON.stringify({goal:[x,z],...progress}));
    } finally {
      await page.keyboard.up('w');
      await page.keyboard.up('Shift');
      await tick();
    }
  }
}
const height = async target => assert.ok(Math.abs((await state()).feet[1]-target)<.05);
async function aim(id) {
  const target=await page.evaluate(id=>raidQA.state().interactions.find(item=>item.id===id).position,id);
  const {feet,eye}=await state();
  const [dx,dy,dz]=target.map((value,i)=>value-eye[i]);
  await pose(feet,Math.atan2(-dx,-dz),Math.atan2(dy,Math.hypot(dx,dz)));
  await tick();
}

async function searchCase(id) {
  await aim(id);
  await press('f');
  const seconds=await page.evaluate(item=>raidQA.state().containers.find(c=>c.id===item)
    .entries.reduce((total,entry)=>total+entry.duration,0),id);
  await tick(Math.ceil((seconds+.3)*60));
  await page.locator('.source-item.revealed').first().waitFor({timeout:10000});
  assert.ok(await page.evaluate(item=>raidQA.state().searched.includes(item),id),id);
  await closeBag();
}

async function research() {
  await start(42);
  await practice();
  await pose([40.5,0,-68],0,.06);
  await capture('01-research-south-approach');
  assert.equal(await page.locator('#floor').textContent(),'科研园');
  await walkRoute([[40.5,-129]]);
  await height(researchPad.height);
  await walkRoute([[24,-129],[24,-148]]);
  await capture('02-research-main-entrance');
  await walkRoute([[24,-157.8]]);
  assert.match(await page.locator('#floor').textContent(),/科研主楼 · 1F/);
  await walkRoute([[29.8,-157.8],[29.8,-169.5],[22.4,-169.5],[22.4,-166.5]]);
  await height(researchUpperY);
  assert.match(await page.locator('#floor').textContent(),/科研主楼 · 2F/);
  await aim('research-upper');
  await capture('03-research-upper');
  await press('f');
  await tick(165);
  await page.locator('.source-item.revealed').first().waitFor({timeout:10000});
  assert.ok(await page.evaluate(()=>raidQA.state().searched.includes('research-upper')));
  await closeBag();

  await walkRoute([[29.8,-169.5],[29.8,-157.8],[24,-157.8],[24,-173.5],[36,-173.5],[36,-196]]);
  await height(0);
  await pose((await state()).feet,Math.PI,.13);
  await capture('04-research-north-stairs');
  assert.equal(await page.locator('#floor').textContent(),'科研园');
  await walkRoute([[36,-173.5],[45.5,-173.5],[45.5,-131],[40.5,-131],[40.5,-155]]);
  await height(lab.y);
  assert.match(await page.locator('#floor').textContent(),/地下实验室 · B1/);
  await page.waitForTimeout(120);
  await capture('05-research-b1-descent');
  assert.equal(await page.locator('#minimap-floor').textContent(),'B1');
  await walkRoute([[40.5,-131]]);
  await height(researchPad.height);
  await walkRoute([[40.5,-159],[16,-159],[16,-166.7]]);
  await aim('lab-power-panel');
  await press('f');
  assert.ok((await state()).flags.includes('lab-power'));
  await walkRoute([[16,-159],[15.4,-155]]);
  await capture('06-research-b1-lift');
  await tick(720);
  assert.equal((await state()).result?.exitId,'lab-lift');
  report.research = {surface:researchPad.height, upper:researchUpperY, below:lab.y,
    checked:['south straight approach','north stairs in both directions','1F and 2F','2F search','B1 ramp both directions','B1 power to freight lift']};
}

async function south() {
  await start(5);
  assert.equal((await state()).spawn.id,'S-C');
  await practice();
  await walkRoute([[123,133.8],[123,122]]);
  await height(transitPad.height);
  await pose((await state()).feet,-Math.PI/2,.04);
  await capture('01-south-transfer-court');
  assert.equal(await page.locator('#floor').textContent(),'交通站与餐饮广场');
  await walkRoute([[136,122],[136,117.75]]);
  await searchCase('transit-dispatch');
  await walkRoute([[136,122],[160.2,122],[160.2,120.5]]);
  await aim('transit-catering');
  await capture('02-south-catering');
  await searchCase('transit-catering');
  await walkRoute([[160.2,122],[123,122],[123,95],[27,95],[27,122.15]]);
  await height(communityPad.height);
  await pose((await state()).feet,-Math.PI/2,.07);
  await capture('03-south-community-plaza');
  assert.equal(await page.locator('#floor').textContent(),'社区救护与活动中心');
  await walkRoute([[45.4,122.15]]);
  await searchCase('community-medical');
  await walkRoute([[27,122.15],[27,155],[26,155],[26,171]]);
  await height(0);
  await tick(315);
  assert.match(await page.locator('#prompt').textContent(),/本局未开放/);
  assert.equal((await state()).result,undefined);

  await walkRoute([[26,155],[-122.1,155],[-122.1,140],[-122.7,134.5]]);
  await height(residentialPad.height);
  await pose((await state()).feet,Math.PI/2,.04);
  await capture('04-south-residential-porches');
  assert.equal(await page.locator('#floor').textContent(),'港务家属区');
  await walkRoute([[-128.7,134.5],[-128.7,131.5],[-143,131.5],[-143,134.5],[-139,134.5]]);
  await height(residentialPad.height+3.2);
  await aim('residential-1-upper');
  await capture('05-south-residential-upper');
  await searchCase('residential-1-upper');
  await walkRoute([[-143,134.5],[-143,131.5],[-128.7,131.5],[-128.7,134.5],[-122.7,134.5],[-122.7,95]]);
  await height(0);

  await start(0);
  assert.equal((await state()).spawn.id,'N-D');
  await practice();
  await pose([123,0,155],Math.PI/2);
  await walkRoute([[26,155],[26,171]]);
  await tick(315);
  assert.equal((await state()).result?.exitId,'highway');
  report.south = {residential:residentialPad.height, community:communityPad.height, transit:transitPad.height,
    searched:['transit-dispatch','transit-catering','community-medical','residential-1-upper'],
    checked:['S-C to transit and cafeteria','transit to community','south exit locked for S-C',
      'residential stairs and upper floor','north raid extracts through south highway']};
}

async function market() {
  await start(8);
  assert.equal((await state()).spawn.id,'S-B');
  await practice();
  await walkRoute([[-83,155.8],[-66,155.8],[-66,148.0],[-66,137.0]]);
  await height(pharmacyPad.height);
  assert.equal(await page.locator('#floor').textContent(),'极光药局');
  await walkRoute([[-66,133.6],[-63.4,133.6]]);
  await aim('pharmacy-cold');
  await capture('01-pharmacy-cold');
  await searchCase('pharmacy-cold');
  await walkRoute([[-66,133.6],[-66,141.15],[-62.6,141.15]]);
  await aim('pharmacy-treatment');
  await capture('02-pharmacy-treatment');
  await searchCase('pharmacy-treatment');
  await walkRoute([[-66,141.15],[-66,119.4],[-74,119.4],[-74,112.15]]);
  assert.match(await page.locator('#floor').textContent(),/便利店/);
  await searchCase('market-convenience');
  await walkRoute([[-74,119.4],[-67.2,119.4],[-67.2,114.25]]);
  assert.match(await page.locator('#floor').textContent(),/五金杂货铺/);
  await searchCase('market-hardware');
  await walkRoute([[-67.2,119.4],[-60.2,119.4],[-60.2,112.75]]);
  assert.match(await page.locator('#floor').textContent(),/街角食铺/);
  await searchCase('market-kitchen');
  await walkRoute([[-60.2,120.55]]);
  await pose((await state()).feet,.53,.10);
  await capture('03-market-frontage');
  await walkRoute([[-60.2,119.4],[-69,119.4],[-79.5,119.4],[-79.5,95]]);
  await height(0);

  await pose([198,0,95],Math.PI);
  await walkRoute([[198,120]]);
  await height(parkingPad.height);
  assert.equal(await page.locator('#floor').textContent(),'公共停车场');
  await pose((await state()).feet,2.65,.06);
  await capture('04-parking');
  await walkRoute([[198,136],[203.6,136]]);
  await searchCase('parking-charge');
  await walkRoute([[198,136],[198,142.96],[187.8,142.96],[187.8,139.5]]);
  await searchCase('parking-booth');
  await walkRoute([[187.8,142.96],[198,142.96],[198,154.8]]);
  await height(0);
  report.market={spawn:'S-B',shops:3,pharmacy:pharmacyPad.height,parking:parkingPad.height,
    checked:['both pharmacy entrances','three shop interiors','parking ramps, booth and charger','seven containers searched']};
}

async function inn() {
  await start(5);
  assert.equal((await state()).spawn.id,'S-C');
  await practice();
  await walkRoute([[123,155],[innDoorX,155]]);
  await height(0);
  await pose((await state()).feet,.49,.11);
  await capture('00-inn-roadside');
  await walkRoute([[innDoorX,139.5]]);
  await capture('01-inn-south-approach');
  await walkRoute([[innDoorX,129.5]]);
  await height(innPad.height);
  assert.equal(await page.locator('#floor').textContent(),'海员旅馆 · 1F');
  await walkRoute([[93.4,130.23]]);
  await aim('inn-reception');
  await capture('02-inn-reception');
  await searchCase('inn-reception');
  await walkRoute([[91.9,129.2]]);
  await pose((await state()).feet,2.03,-.09);
  await capture('02b-inn-lounge');
  await walkRoute([[innDoorX,129.5],[innDoorX,122.1],[89.65,122.1]]);
  await searchCase('inn-linen');
  await walkRoute([[innDoorX,122.1],[innDoorX,116.7],[90.05,116.7]]);
  await searchCase('inn-luggage');
  await walkRoute([[innDoorX,116.7],[innDoorX,129.5],[innStair.x,129.5],[innStair.x,115.7],[99.1,115.7]]);
  await height(innUpperY);
  assert.equal(await page.locator('#floor').textContent(),'海员旅馆 · 2F');
  await page.waitForTimeout(120);
  await capture('03-inn-upper-landing');
  assert.equal(await page.locator('#minimap-floor').textContent(),'2F');
  for(const [z,id] of [[117.1,'inn-crew'],[124.4,'inn-twin'],[132.4,'inn-corner']]){
    await walkRoute([[99.1,z],[90.75,z]]);
    await aim(id);
    await capture(id);
    await searchCase(id);
    await walkRoute([[99.1,z]]);
  }
  await walkRoute([[99.1,115.7],[innStair.x,115.7],[innStair.x,129.5],[innDoorX,129.5],[innDoorX,95]]);
  await height(0);
  await walkRoute([[innDoorX,121]]);
  await height(innPad.height);
  await walkRoute([[innDoorX,155]]);
  await height(0);
  report.inn={spawn:'S-C',street:innPad.height,upper:innUpperY,
    searched:['inn-reception','inn-linen','inn-luggage','inn-crew','inn-twin','inn-corner'],
    checked:['south approach','north approach','stairs both ways','minimap level','three guest rooms']};
}
async function loadout() {
  const verifySlotOrder = root => page.locator(root).evaluate(el=>{
    const get=key=>el.querySelector('[data-gear-slot="'+key+'"]').getBoundingClientRect();
    const photo=el.querySelector('.gear-top canvas').getBoundingClientRect();
    const wear=['head','shield','pack'].map(get), weapons=['primary1','primary2','pistol','knife'].map(get);
    return {
      squares:[...wear,...weapons].every(r=>Math.abs(r.width-r.height)<1&&r.width>=46),
      vertical:wear.every((r,i)=>r.left>=photo.right && (!i||r.top>wear[i-1].top)),
      below:weapons.every(r=>r.top>=photo.bottom),
      paired:weapons[0].top===weapons[1].top&&weapons[2].top===weapons[3].top&&weapons[0].top<weapons[2].top,
    };
  });
  let warehouse;
  await start(5,false,async()=>{
    await page.setViewportSize({width:1440,height:900});
    await click('.outpost-nav [data-outpost=prepare]');
    warehouse=await verifySlotOrder('#prepare-pane .gear-arrangement');
    assert.deepEqual(warehouse,{squares:true,vertical:true,below:true,paired:true});
    await capture('warehouse-squares');
    const pistol=page.locator('#weapon-slots [data-gear-slot=pistol]');
    assert.equal(await pistol.textContent(),'');
    await pistol.click();
    assert.match(await page.locator('#stash-detail').textContent(),/港卫 P8/);
    await page.setViewportSize({width:896,height:504});
  });
  await practice();
  await pose([innDoorX,0,155],0,-1.03);
  await press('Escape');
  await page.selectOption('#creative-item','alpine');
  await click('#creative-drop');
  await resume();
  await page.waitForFunction(()=>document.querySelector('#prompt').textContent.includes('查看'),undefined,{polling:25,timeout:5000});
  await press('f');
  await click('button.pack-source');
  await page.getByRole('button',{name:'装备此包'}).click({force:true});
  const confirm=page.getByRole('button',{name:'确认装备'});
  if(await confirm.isVisible()) await confirm.click({force:true});
  await page.locator('#backpack-panel:not(.has-source):not([hidden]) .pack-layout[data-pack=alpine]').waitFor();
  const check = () => page.evaluate(()=>{
    const box = selector => {
      const r=document.querySelector(selector).getBoundingClientRect();
      return {width:r.width,height:r.height,x:r.x,right:r.right};
    };
    const slots=[...document.querySelectorAll('#loadout button')].map(b=>{
      const r=b.getBoundingClientRect();
      return {slot:b.dataset.gearSlot,width:r.width,height:r.height,text:b.textContent.trim(),icon:!!b.firstElementChild};
    });
    return {gear:box('.equipment'),carry:box('.carry-column'),portrait:box('.operator-portrait'),
      source:box('.bag-container'),window:box('.bag-window'),overflow:document.querySelector('.bag-window').scrollWidth-document.querySelector('.bag-window').clientWidth,slots};
  });
  const viewports=[[1440,900],[768,620],[430,780]];
  const verify=(m,w)=>{
    assert.equal(m.slots.length,7);
    for(const slot of m.slots)
      assert.ok(Math.abs(slot.width-slot.height)<1 && slot.width>=46 && slot.text==='' && slot.icon,JSON.stringify({w,slot}));
    assert.ok(m.portrait.width>=85&&m.portrait.height>90,JSON.stringify({w,m}));
    assert.ok(m.overflow<=1&&m.window.x>=0&&m.window.right<=w,JSON.stringify({w,m}));
  };
  report.loadout={warehouse,solo:[],source:[]};
  for(const [w,h] of viewports){
    await page.setViewportSize({width:w,height:h});
    await capture('loadout-solo-'+w);
    const m=await check();
    verify(m,w);
    assert.deepEqual(await verifySlotOrder('#loadout'),{squares:true,vertical:true,below:true,paired:true});
    assert.equal(m.source.width,0);
    assert.ok(m.gear.width<m.carry.width && m.portrait.height>1.7*m.portrait.width);
    report.loadout.solo.push({w,gearWidth:m.gear.width,carryWidth:m.carry.width,slotWidth:m.slots[0].width});
  }
  await page.setViewportSize({width:1440,height:900});
  const pistol='#backpack-panel #loadout [data-gear-slot=pistol]';
  await click(pistol);
  assert.equal(await page.locator(pistol).textContent(),'');
  assert.equal(await page.locator('#selected-item .item-name').textContent(),'港卫 P8');
  assert.match(await page.locator('#selected-item .item-description').textContent(),/8 发/);
  await page.getByRole('button',{name:'收进格子',exact:true}).click();
  const stowed=page.locator('#carry-grids').getByRole('button',{name:'港卫 P8',exact:true});
  await stowed.click();
  await page.locator('#bag-detail').getByRole('button',{name:'装备',exact:true}).click();
  await page.locator(pistol+':not(.empty-gear)').waitFor();
  await closeBag();
  await pose([93.4,innPad.height,130.23]);
  await aim('inn-reception');
  await press('f');
  await page.locator('.bag-container').waitFor({state:'visible'});
  assert.deepEqual(await page.locator('#container-labels span').allTextContents(),['档案柜','文件档案','生活用品']);
  for(const [w,h] of viewports){
    await page.setViewportSize({width:w,height:h});
    await capture('loadout-source-'+w);
    const m=await check();
    verify(m,w);
    assert.ok(m.source.width>150);
    if(w>920) assert.ok(m.gear.x<m.carry.x&&m.carry.x<m.source.x);
    report.loadout.source.push({w,sourceWidth:m.source.width});
  }
  await page.setViewportSize({width:1440,height:900});
  await tick(150);
  await page.locator('#container-content .source-item.revealed').first().click();
  assert.ok(['documents','personal'].includes(await page.locator('#selected-item [data-item-tag]').getAttribute('data-item-tag')));
  assert.ok(await page.locator('#selected-item .loot-quality').textContent());
  await capture('loot-item-labels');
  await closeBag();
  report.loadout.stowAndEquip=true;
}
async function interiors() {
  await start(9);
  await practice();
  await pose([91.9,innPad.height,129.2],2.03,-.09);
  await walkRoute([[91.1,128.85]]);
  await pose((await state()).feet,1.40,-.06);
  await capture('inn-tea-and-lounge');

  await pose([12.3,0,-8.6]);
  await walkRoute([[18.7,-8.6],[18.7,-20.72],[8.35,-20.72]]);
  await height(officeStair.rise);
  await searchCase('duty-card');
  await walkRoute([[8.35,-14.05],[5.85,-14.05]]);
  await aim('office-staff');
  await capture('office-staff-furnishings');

  await pose([190.35,archiveUpperY,-151.52],0);
  await capture('archive-review-floor');
  await walkRoute([[194.4,-151.52],[194.4,-143.6],[187.9,-143.6]]);
  await aim('annex-archive-chart');
  await capture('archive-chart-cabinet');
  await searchCase('annex-archive-chart');
  await walkRoute([[194.4,-143.6],[194.4,-151.52],[archiveStair.x,-151.52],[archiveStair.x,-139.18],[195,-139.18]]);
  await height(archivePad.height);

  const source=await page.evaluate(()=>raidQA.state().interactions.find(target=>target.id==='lab-research').position);
  await pose([source[0],lab.y,source[2]+1.65]);
  await aim('lab-research');
  await press('f');
  const original=await page.evaluate(()=>raidQA.state().containers.find(c=>c.id==='lab-research').entries);
  await tick(Math.ceil((original.reduce((n,e)=>n+e.duration,0)+.3)*60));
  const red=page.locator('#container-content').getByRole('button',{name:'绝版光谱标定片',exact:true});
  await red.waitFor();
  await red.click();
  assert.equal(await page.locator('#selected-item [data-item-tag]').getAttribute('data-item-tag'),'research');
  assert.equal(await page.locator('#selected-item .loot-quality').textContent(),'机密');
  await capture('b1-red-loot');
  const take=page.locator('#bag-detail').getByRole('button',{name:'拾取',exact:true});
  await take.click();
  assert.ok(await page.evaluate(()=>raidQA.state().backpack.some(entry=>entry.item==='spectral-master')));
  report.interiors={inn:true,logisticsFloor:officeStair.rise,archiveFloors:[archivePad.height,archiveUpperY],redLoot:'spectral-master'};
}
async function annex() {
  await start(1);
  assert.equal((await state()).spawn.id, 'N-C');
  await practice();
  await walkRoute([[141,-196],[80,-196],[80,-150.1],[80,-142.3]]);
  await height(observationPad.height);
  assert.equal(await page.locator('#floor').textContent(), '隔离观察设施');
  await walkRoute([[80,-140.9],[75.3,-140.9]]);
  await aim('observation-intake');
  await capture('01-observation-corridor');
  await searchCase('observation-intake');
  await walkRoute([[80,-142.3]]);
  for (const [x,id] of [[84,'observation-medical'],[93,'quarantine-samples']]) {
    await walkRoute([[x,-142.3],[x,-137.1]]);
    await searchCase(id);
    await walkRoute([[x,-142.3]]);
  }
  await walkRoute([[80,-142.3],[80,-150.1],[104,-150.1]]);
  await pose((await state()).feet, -Math.PI / 2, .08);
  await capture('02-research-bridge');
  await walkRoute([[195,-150.1]]);
  await height(archivePad.height);
  assert.equal(await page.locator('#floor').textContent(), '科研档案中心 · 1F');
  await walkRoute([[193,-150.1],[193,-142.1]]);
  await aim('annex-archive-files');
  await capture('03-archive-stacks');
  await searchCase('annex-archive-files');
  await walkRoute([[193,-151.5],[207,-151.5],[207,-150.2]]);
  await searchCase('annex-archive-reading');
  await walkRoute([[207,-151.5],[217.4,-151.5],[217.4,-142.8]]);
  await aim('annex-archive-server');
  await capture('04-archive-server-room');
  await searchCase('annex-archive-server');
  const {x:stairX}=archiveStair;
  await walkRoute([[217.4,-151.5],[195,-151.5],[195,-139.18],[stairX,-139.18],[stairX,-151.52],[190.35,-151.52]]);
  await height(archiveUpperY);
  assert.equal(await page.locator('#floor').textContent(),'科研档案中心 · 2F');
  await aim('annex-archive-index');
  await page.waitForTimeout(105);
  await capture('05-archive-upper-index');
  assert.equal(await page.locator('#minimap-floor').textContent(),'2F');
  await searchCase('annex-archive-index');
  await walkRoute([[194.4,-151.52],[194.4,-143.6],[187.9,-143.6]]);
  await searchCase('annex-archive-chart');
  await walkRoute([[194.4,-143.6],[194.4,-151.52],[stairX,-151.52],[stairX,-139.18],[195,-139.18],[195,-151.5]]);
  await height(archivePad.height);
  assert.equal(await page.locator('#floor').textContent(),'科研档案中心 · 1F');
  await walkRoute([[223.8,-151.5],[223.8,-156.1],[216,-156.1],[216,-217.4]]);
  await height(ridgeCrest.height);
  assert.equal(await page.locator('#floor').textContent(), '东北山脊');
  await pose((await state()).feet, Math.PI, -.11);
  await capture('06-ridge-overlook');
  await walkRoute([[216,-156.1],[195,-156.1],[195,-198.5]]);
  await height(0);
  const bundle = await page.locator('script[type=module]').getAttribute('src');
  report.annex = { bundle, spawn: 'N-C', elevation: archivePad.height, archiveUpperY, summit: ridgeCrest.height, searched: 8, bridge: true, returnedToRoad: true };
}
async function civic() {
  await start(2);
  await practice();
  await pose([-141,0,35]);
  await walkRoute([[-141,44.8],[-133.9,44.8],[-133.9,49],[-132,49.52]]);
  assert.equal(await page.locator('#floor').textContent(),'港务调度办公室 · 1F');
  await searchCase('harbor-dispatch-kit');
  await walkRoute([[-133.9,49],[-133.9,44.8],[-141,44.8],[-141,38.5],[-150,38.5],[-150,39],[-150,51],[-145,52],[-137,51.5]]);
  await height(dispatchUpperY);
  assert.equal(await page.locator('#floor').textContent(),'港务调度办公室 · 2F');
  await searchCase('harbor-dispatch-office');
  await walkRoute([[-145,52],[-153,52],[-153,46.8]]);
  await pose((await state()).feet,Math.PI/2,-.05);
  await capture('07-dispatch-waterfront');
  await walkRoute([[-153,52],[-150,52],[-150,51],[-150,39],[-150,38.5],[-141,38.5],[-141,35]]);
  await height(0);

  const upperTerrace=northTerrace.height;
  await pose([-115,upperTerrace,-179]);
  await walkRoute([[-136,-179],[-136,-183.4]]);
  await searchCase('north-customs-locker');
  await walkRoute([[-136,-179],[-115,-179],[-115,-204],[-139,-204]]);
  assert.equal(await page.locator('#floor').textContent(),'海岸气象观察站 · 1F');
  await searchCase('north-observatory-console');
  await walkRoute([[-132,-204],[-132,-197.14],[-147.5,-197.14],[-147.5,-212],[-141,-212],[-141,-205.7]]);
  await height(observatoryUpperY);
  assert.equal(await page.locator('#floor').textContent(),'海岸气象观察站 · 2F');
  await searchCase('north-observatory-upper');
  await walkRoute([[-141,-212.05],[-151.2,-212.05],[-151.2,-207.05]]);
  await pose((await state()).feet,Math.PI/2,-.08);
  await page.waitForTimeout(105);
  await capture('08-weather-station-waterfront');
  assert.equal(await page.locator('#minimap-floor').textContent(),'2F');
  await walkRoute([[-151.2,-212.05],[-147.5,-212.05],[-147.5,-197.14],[-132,-197.14],[-132,-204],[-124.9,-204]]);
  await height(upperTerrace);
  report.civic = { searched: 5, dispatchUpperY, observatoryUpperY, returnedToRoad: true };
}
async function customsFloor() {
  await page.setViewportSize({width:1150,height:885});
  await start(2);
  assert.equal((await state()).spawn.id,'N-A');
  const y = northTerrace.height;
  await pose([-122,y,-179],Math.PI/2);
  await walkRoute([[-132,-179],[-132,-177.4]]);
  await height(y);
  const standing = [[-131.5,y,-179.2],[-133.1,y,-179.3],[-135.6,y,-178.7]];
  for(const [i,feet] of standing.entries()){
    await pose(feet,(136+i*4)*Math.PI/180,-.18);
    await capture('customs-southwest-'+i,94);
  }
  await pose([-146.2,y,-178.6],-Math.PI/2,-.25);
  await capture('customs-east-entry',94);
  await walkRoute([[-145,-179],[-136,-179],[-136,-183.4]]);
  await searchCase('north-customs-locker');
  await walkRoute([[-136,-179],[-122,-179]]);
  await height(y);
  report['customs-floor'] = {views: standing.length+1, searched: 'north-customs-locker', returnedToRoad: true};
}
async function floorFinishes() {
  await page.setViewportSize({width:1120,height:800});
  await start(2);
  await practice();
  const views=[
    ['living-room',[-132,3.9,125.9],Math.PI,-.42],
    ['warehouse-join',[6.4,3.12,14.9],Math.PI,-.46],
    ['archive-south-wall',[207.6,8.1,-141.6],Math.PI,-.41],
    ['market-footpath',[-78.1,0,112],Math.PI,-.42],
    ['harbor-landing',[-165.3,0,-2.7],Math.PI,-.36],
    ['drain-crossing',[154,0,-38],-Math.PI/2,-.37],
    ['north-road-spur',[-124.3,8,-178],-Math.PI/2,-.40],
  ];
  for(const [name,feet,yaw,pitch] of views){
    await pose(feet,yaw,pitch);
    await capture(name,92);
    await pose([feet[0]+.075,feet[1],feet[2]+.08],yaw+.045,pitch);
    await capture(name+'-shift',92);
  }
  await pose([6.4,3.12,14.9]);
  await walkRoute([[6.4,18.9],[2.6,18.9],[6.4,18.9],[6.4,14.9]]);
  await height(3.12);
  await pose([154,0,-38]);
  await walkRoute([[171,-38],[171,-26],[154,-26]]);
  await height(0);
  await pose([-165.3,0,0]);
  await walkRoute([[-187.8,0]]);
  await height(shipLevels.cabin);
  await walkRoute([[-164.5,0]]);
  await height(0);
  report['floor-finishes']={views:views.length*2,walked:['freight mezzanine','drain crossings','gangway']};
}
async function terrain() {
  await start(3);
  assert.equal((await state()).spawn.id, 'S-A');
  await practice();
  await walkRoute([[-151,63],[-160.5,63],[-160.5,78]]);
  await height(tidalWalk.height);
  await capture('06-tidal-walk');
  await walkRoute([[-160.5,93],[-151,93]]);
  await height(0);
  await press('m');
  assert.ok(await page.locator('#tactical-map').isVisible());
  await capture('07-land-outline');
  report.terrain = { spawn: 'S-A', tidal: tidalWalk.height, returnedToRoad: true };
}
async function street() {
  await start(3);
  await practice();
  const visited=[];
  for (const id of [12,4,20,39,42]) {
    const plan=streetPlans.find(lot=>lot.id===id);
    assert.ok(plan && isStreetBuilding(plan));
    const entry=plan.entries[0];
    const outside=[entry.x+entry.nx*.85,entry.z+entry.nz*.85];
    const coordinates=cell=>[cell.x,cell.z];
    const cells=[entry.cell], parents=new Map([[entry.cell,null]]);
    for(const cell of cells)for(const next of plan.cells){
      if(parents.has(next)||Math.abs(cell.col-next.col)+Math.abs(cell.row-next.row)!==1)continue;
      parents.set(next,cell);
      cells.push(next);
    }
    await pose([outside[0],0,outside[1]]);
    await walkRoute([coordinates(entry.cell)]);
    assert.equal(await page.locator('#floor').textContent(),plan.name);
    const searched=[];
    for(const fixture of plan.fixtures.filter(x=>x.room!=='a')){
      assert.ok(parents.has(fixture.cell),fixture.id);
      const route=[];
      for(let cell=fixture.cell;parents.get(cell);cell=parents.get(cell))route.push(coordinates(cell));
      await walkRoute(route.reverse());
      const [x,,z]=fixturePosition(fixture.wall);
      const delta=[x-fixture.cell.x,z-fixture.cell.z];
      const scale=Math.min(1,2.15/Math.hypot(...delta));
      await walkRoute([[x-scale*delta[0],z-scale*delta[1]]]);
      await searchCase(fixture.id);
      searched.push(fixture.id);
      if(fixture.room==='b'){
        await aim(fixture.id);
        await capture(`street-${plan.district}-${plan.roof}`);
      }
      await walkRoute([coordinates(fixture.cell),...route.slice(0,-1).reverse(),coordinates(entry.cell)]);
    }
    await walkRoute([outside]);
    visited.push({id,name:plan.name,district:plan.district,roof:plan.roof,searched});
  }
  report.street=visited;
}
async function worksites() {
  await start(8);
  await practice();
  const searched=[];
  async function collect(id) {
    await searchCase(id);
    searched.push(id);
  }
  await pose([-78,0,-23],Math.PI);
  await walkRoute([[-78,-13],[-65,-13],[-65,16.8],[-84.95,16.8]]);
  await height(sortingStair.rise);
  assert.equal(await page.locator('#floor').textContent(), '物流分拣中心 · 夹层');
  await collect('freight-loft-1');
  await pose((await state()).feet,-1.11,-.18);
  await capture('01-sorting-conveyors');
  await walkRoute([[-65,16.8],[-65,-13],[-78,-13],[-78,-24],[-41,-24],[-41,-11.55],[-31.4,-11.55],[-31.4,-17.05]]);
  await collect('vehicle-dispatch');
  await pose((await state()).feet,2.36,-.07);
  await capture('02-vehicle-court');
  await walkRoute([[-31.4,-11.55],[-4,-11.55],[-4,-6.12],[12.3,-6.12],[12.3,-8.40],[18.7,-8.40],[18.7,-20.83],[8.35,-20.83]]);
  await height(officeStair.rise);
  assert.equal(await page.locator('#floor').textContent(), '物流办公楼 · 2F');
  await aim('duty-card');
  await capture('03-office-duty-desk');
  await collect('duty-card');
  await walkRoute([[18.7,-20.83],[18.7,-8.40],[12.3,-8.40],[12.3,-5.50]]);
  await height(0);

  await pose([149,0,-38],-Math.PI/2);
  await walkRoute([[173.3,-38],[149,-38],[149,-26],[171,-26]]);
  await height(0);
  await pose((await state()).feet, Math.PI/2,-.20);
  await capture('04-drainage-crossings');
  await walkRoute([[188.9,-26],[188.9,-32]]);
  await collect('control-test');
  await walkRoute([[188.9,-26],[207.65,-26],[207.65,-31.35],[208.1,-31.35]]);
  await collect('control-service');
  await walkRoute([[207.65,-31.35],[207.65,-26],[197.5,-26],[197.5,-18.1],[201,-18.1],[201,-32.2],[187.3,-32.2],[187.3,-29.3]]);
  await height(controlStair.rise);
  assert.equal(await page.locator('#floor').textContent(), '工业控制中心 · 2F');
  await collect('control-observation');
  await pose((await state()).feet, 1.39,-.10);
  await capture('05-control-observation');
  await walkRoute([[187.3,-32.2],[201,-32.2],[201,-18.1],[197.5,-18.1],[197.5,-26],[182.5,-26]]);
  await height(0);
  const bundle=await page.locator('script[type=module]').getAttribute('src');
  report.worksites={bundle,searched,drainCrossings:2,stairRuns:3};
}
async function phase35d() {
  const viewport={width:1440,height:900};
  await page.setViewportSize(viewport);
  const items=Object.keys(itemSpecs);
  await page.addInitScript(ids=>{
    localStorage.setItem('wasteland-raid.warehouse.v1:qa-35d',JSON.stringify(Object.fromEntries(ids.map(id=>[id,1]))));
  },items);
  let artCount=0, silhouetteCount=0;
  await start(42,false,async()=>{
    await click('.outpost-nav [data-outpost=prepare]');
    const stash=page.locator('#stash-grid [data-stock-entry]');
    assert.equal(await stash.count(),items.length);
    const art=await stash.evaluateAll(tiles=>tiles.map(tile=>{
      const image=tile.querySelector('canvas'), pixels=image.getContext('2d').getImageData(0,0,image.width,image.height).data;
      let alpha='';
      for(let i=3;i<pixels.length;i+=4)alpha+=pixels[i]>160?'1':'0';
      return {name:tile.getAttribute('aria-label'),image:image.toDataURL(),alpha};
    }));
    artCount=new Set(art.map(icon=>icon.image)).size;
    silhouetteCount=new Set(art.map(icon=>icon.alpha)).size;
    assert.equal(artCount,items.length);
    assert.equal(silhouetteCount,items.length);
    const stock=(item)=>page.locator('#stash-grid').getByRole('button',{name:itemSpecs[item].name,exact:true});
    for(const item of ['pistol','knife','brine-reference','pulse-logger','servo','spectral-master','tally-slip','head-survey']){
      await stock(item).click();
      assert.equal(await page.locator('#stash-detail .item-description').textContent(),itemDescriptions[item]);
      assert.equal(await page.locator('#stash-detail .item-name').evaluate(node=>node.style.color), rgb(itemSpecs[item].color));
    }
    await stock('sling').click({modifiers:['Shift']});
    const pack=page.locator('#equipment-slots [data-gear-slot=pack]');
    assert.equal(await pack.getAttribute('data-provenance'),null);
    await click('#reset-loadout');
    assert.equal(await page.locator('#issued-choices button').count(),1);
    assert.match(await page.locator('#issued-preview').textContent(),/弹匣 8 发 · 备弹 15 发/);
    assert.match(await page.locator('#issued-preview').textContent(),/随身合计 24 格/);
    await capture('issued-choice');
    await click('#issued-cancel');
    assert.equal(await pack.getAttribute('data-provenance'),null);
    await click('#reset-loadout');await click('#issued-confirm');
    assert.equal(await pack.getAttribute('data-provenance'),'issued');
    assert.equal(await stock('sling').count(),1);
    assert.equal(await page.locator('.issued-mark').count(),0);
    const ammo=page.locator('#stash-grid').getByRole('button',{name:'9mm 弹药',exact:true});
    await ammo.click({modifiers:['Shift']});
    const mixed=page.locator('#prepare-grid [data-provenance=mixed]');
    assert.equal(await mixed.getAttribute('aria-description'),'配发 15 · 自带 1');
    await click('.outpost-nav [data-outpost=buy]');
    await page.getByRole('button',{name:'检视 港卫 P8',exact:true}).click();
    assert.equal(await page.locator('#trade-inspection .item-description').textContent(),itemDescriptions.pistol);
    await click('#trade-inspection-close');
  });
  await press('Tab');
  assert.equal(await page.locator('#loadout [data-gear-slot=pack]').getAttribute('data-provenance'),'issued');
  await click('#loadout [data-gear-slot=pistol]');
  assert.equal(await page.locator('#selected-item .item-description').textContent(),itemDescriptions.pistol);
  assert.equal(await page.locator('#selected-item .item-name').evaluate(node=>node.style.color),rgb(itemSpecs.pistol.color));
  await capture('raid-inspection');
  await closeBag();

  const open=async()=>{
    await press('m');
    await page.locator('#tactical-map').waitFor({state:'visible'});
    await page.waitForFunction(()=>!document.pointerLockElement);
    await tick(8);
  };
  const select=async level=>{await click('#map-floors [data-floor='+level+']');await tick(8);};
  const map=page.locator('#tactical-map'), canvas=page.locator('#map-canvas');
  await open();
  assert.equal(await map.getAttribute('data-floor'),'ground');
  assert.equal(await page.locator('#map-exits [data-exit][data-state=ready]').count(),1);
  const locked=page.locator('#map-exits [data-state=locked]').filter({hasText:/北部检查口|南部公路出口/});
  await locked.click();await tick(8);
  assert.match(await page.locator('#map-exit-detail').textContent(),/本局未开放/);
  await click('#map-reset');await tick(8);
  await capture('ground-overview');
  const bounds=await canvas.boundingBox();
  await page.mouse.move(bounds.x+bounds.width*.45,bounds.y+bounds.height*.45);
  await page.mouse.wheel(0,-420);await tick(8);
  assert.ok(Number(await map.getAttribute('data-zoom'))>1);
  await click('#map-zoom-in');await tick(8);
  const before=await map.getAttribute('data-center');
  await page.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.5);
  await page.mouse.down();await page.mouse.move(bounds.x+bounds.width*.5+84,bounds.y+bounds.height*.5+59,{steps:4});await page.mouse.up();
  await tick(8);
  assert.notEqual(await map.getAttribute('data-center'),before);
  await canvas.click({position:{x:bounds.width*.55,y:bounds.height*.60}});await tick(8);
  assert.match(await page.locator('#map-marker-status').textContent(),/路标 \d+ m/);
  await click('#map-clear-marker');await tick(8);
  assert.equal(await page.locator('#map-marker-status').textContent(),'');
  assert.equal((await state()).weapon.loaded,8);
  for(const level of ['upper','b1','cabin','deck','sun']){
    await select(level);
    assert.equal(await map.getAttribute('data-floor'),level);
    assert.equal(await page.locator('#map-exits [data-exit]').count(),level==='b1'?1:0);
  }
  await select('b1');
  await click('#map-exits [data-exit=lab-lift]');await tick(8);
  assert.match(await page.locator('#map-exit-detail').textContent(),/需要开启实验室配电柜/);
  await capture('underground-lift');
  await pose([-211,shipLevels.sun,30],0);await tick(8);
  await click('#map-recenter');await tick(8);
  assert.equal(await map.getAttribute('data-floor'),'sun');
  assert.equal(await page.locator('#minimap-floor').textContent(),'顶层甲板');
  await page.setViewportSize({width:405,height:695});await tick(12);
  const compact=await map.boundingBox();
  assert.ok(compact.x>=0&&compact.x+compact.width<=405&&compact.height<=695);
  await capture('map-compact');
  await page.setViewportSize(viewport);
  await click('#tactical-close');
  await page.waitForFunction(()=>raidQA.state().locked);
  for(const key of ['m','Escape']){
    await open();await page.keyboard.press(key);
    await page.waitForFunction(()=>raidQA.state().locked);
    assert.equal(await map.isVisible(),false);
  }
  const active=await page.evaluate(()=>{const {exits,spawn}=raidQA.state();return exits.find(e=>e.openForSpawnSide===spawn.side);});
  await pose(active.position,0);await open();
  assert.equal((await state()).countdown.exit.id,active.id);
  const remaining=(await state()).countdown.remaining;
  await tick(60);
  assert.ok((await state()).countdown.remaining<remaining-.8);
  await tick(300);
  assert.equal((await state()).result?.outcome,'extracted');
  assert.equal((await state()).result.items.sling,undefined);
  assert.equal(await map.isVisible(),false);
  report.phase35d={artCount,silhouetteCount,extractedWithMapOpen:active.id,viewport:compact};
}

function rgb(hex) {
  return 'rgb('+hex.slice(1).match(/../g).map(n=>parseInt(n,16)).join(', ')+')';
}
try {
  for(const [name,fn] of Object.entries({districts,bags,movement,exits,service,routes,controls,feel,research,south,market,inn,loadout,interiors,annex,civic,'customs-floor':customsFloor,'floor-finishes':floorFinishes,terrain,street,worksites,phase35d})){
    if(cases.has(name)){await fn();console.log(name+' passed');}
  }
  assert.deepEqual(errors,[]);
} finally {await writeFile(path.join(output,'report-'+[...cases].join('-')+'.json'),JSON.stringify({errors,...report}));await browser.close();}
