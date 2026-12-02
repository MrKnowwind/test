import assert from 'node:assert/strict';
import {communityPad,residentialPad,transitPad} from '../src/world/southPlan.ts';
import {parkingPad} from '../src/world/marketPlan.ts';
import {archivePad,observationPad} from '../src/world/researchAnnexPlan.ts';
import {innUpperY} from '../src/world/innPlan.ts';
import {lab,researchPad,researchUpperY} from '../src/world/researchPlan.ts';
import {rampHeight} from '../src/world/worldQueries.ts';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const root=path.resolve(process.argv[2]??'dist'), output=path.resolve(process.argv[3]??'test-results/harbor');await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1}),errors=[],checks=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console', message => {
    if (message.type()==='error' && /shader|webgl/i.test(message.text())) errors.push(message.text());
  });
  await page.route('http://127.0.0.1:4173/**',async route=>{const file=new URL(route.request().url()).pathname.slice(1)||'index.html';await route.fulfill({body:await readFile(path.join(root,file)),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'});});
  // Keep the raid input gate active without giving Chrome control of the host cursor.
  await page.addInitScript(()=>{
    let lockedElement=null;
    function setLock(element) {
      if(lockedElement===element)return;
      lockedElement=element;
      queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')));
    }
    Object.defineProperty(document,'pointerLockElement',{get:()=>lockedElement});
    document.exitPointerLock=()=>setLock(null);
    Element.prototype.requestPointerLock=async function(){setLock(this);};
  });
  await page.addInitScript(()=>{let queue=new Map(),id=0,time,paint=true;window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};window.cancelAnimationFrame=i=>queue.delete(i);for(const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){const draw=WebGL2RenderingContext.prototype[key];WebGL2RenderingContext.prototype[key]=function(...args){if(paint)return draw.apply(this,args);};}window.tickHarbor=(n,render)=>{time??=performance.now();for(let i=0;i<n;i++){const q=queue;queue=new Map();time+=1000/60;paint=render&&i===n-1;for(const cb of q.values())cb(time);}paint=true;};});
  if(process.argv.includes('--lab-performance')) await page.addInitScript(()=>{
    let context, buffers=0, bytes=0, programs=0;
    const gl=WebGL2RenderingContext.prototype;
    const upload=gl.bufferData, create=gl.createProgram;
    gl.bufferData=function(target, data, ...rest){
      context=this;buffers++;bytes+=typeof data==='number'?data:data?.byteLength??0;
      return upload.call(this,target,data,...rest);
    };
    gl.createProgram=function(){programs++;return create.call(this);};
    window.sampleLaboratory=()=>{
      buffers=bytes=programs=0;
      const start=performance.now();
      window.tickHarbor(1,true);
      const submit=performance.now()-start;
      context?.finish();
      return {submit, includingGPU:performance.now()-start,buffers,bytes,programs,feet:raidQA.state().feet};
    };
  });
  const tick=(n=2,render=false)=>page.evaluate(([n,render])=>window.tickHarbor(n,render),[n,render]),state=()=>page.evaluate(()=>raidQA.state());
  const pose=async (p,yaw=0,pitch=0)=>{await page.evaluate(([p,y,t])=>raidQA.pose(p,y,t),[p,yaw,pitch]);await tick();};
  const screenshot=async (name)=>{await tick(1,true);await page.screenshot({path:path.join(output,name+'.jpg'),quality:87,timeout:90000});};
  async function checkClimb(name,feet,yaw,top){
    await pose(feet,yaw);
    const jump=async()=>{await page.keyboard.down('Space');await tick(1);await page.keyboard.up('Space');};
    await jump();await tick(3);await jump();
    for(let i=0;i<14&&(await state()).stance!=='climb';i++)await tick(1);
    assert.equal((await state()).stance,'climb',name);
    await tick(6);await screenshot('grab-'+name);
    await tick(45);
    const landed=await state();
    assert.ok(landed.grounded&&Math.abs(landed.feet[1]-top)<.02,JSON.stringify(landed.feet));
    assert.ok(Math.hypot(landed.feet[0]-feet[0],landed.feet[2]-feet[2])>.9,name);
    checks.push({[name]:landed.feet});
  }
  await page.goto('http://127.0.0.1:4173/?qa=1&seed=42',{timeout:90000});await page.locator('#primary:enabled').waitFor({timeout:90000});await page.locator('#primary').evaluate(button=>button.click());await page.waitForFunction(()=>raidQA.state().locked,undefined,{polling:25,timeout:90000});await tick();
  if(process.argv.includes('--lab-performance')){
    const samples=[];
    for(let pass=0;pass<2;pass++){
      for(const z of [-131.3,-135,-139,-142,-145,-148,-149.8,-151.3,-153,-158,-163]){
        await page.evaluate(([y,z])=>raidQA.pose([40.5,y,z],0,-.05),
          [z>-133?researchPad.height:z<-150?lab.y:rampHeight(z),z]);
        for(let i=0;i<2;i++)samples.push({pass,...await page.evaluate(()=>window.sampleLaboratory())});
      }
      const arrived=await state();
      assert.ok(arrived.feet[2]<-152 && Math.abs(arrived.feet[1]-lab.y)<.05,JSON.stringify(arrived.feet));
    }
    assert.deepEqual(errors,[]);
    await writeFile(path.join(output,'report.json'),JSON.stringify(samples,null,2));
    if(process.argv.includes('--assert-lab-warm'))
      assert.ok(samples.filter(sample=>sample.feet[2]<=-142).every(sample=>sample.programs===0),
        'The B1 approach must not create a rendering program');
    for(let pass=0;pass<2;pass++){
      const route=samples.filter(sample=>sample.pass===pass);
      const times=route.map(sample=>sample.includingGPU).sort((a,b)=>a-b);
      const entries=route.filter(sample=>sample.bytes>0 || sample.programs>0);
      console.log(JSON.stringify({pass,frames:route.length,p95:times[Math.floor(times.length*.95)],
        peak:Math.max(...times), uploads:entries.length, bytes:entries.reduce((sum,sample)=>sum+sample.bytes,0),
        programs:entries.reduce((sum,sample)=>sum+sample.programs,0)}));
    }
    await pose([40.5,rampHeight(-145),-145]);
    await page.keyboard.down('w');
    await tick(150);
    await page.keyboard.up('w');
    const walked=await state();
    assert.ok(walked.feet[2]<-151 && Math.abs(walked.feet[1]-lab.y)<.05,JSON.stringify(walked.feet));
    await screenshot('b1-walk-from-ramp');
    assert.deepEqual(errors,[]);
  }else if(process.argv.includes('--dusk-actions')){
    const press=async key=>{await page.keyboard.down(key);await tick(1);await page.keyboard.up(key);await tick(1);};
    const click=selector=>page.locator(selector).evaluate(button=>button.click());
    await pose([-126.3,1.2,27],1.01,-.04);
    await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mousedown',{button:0})));
    await tick(3);
    await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mouseup',{button:0})));
    await tick(36);
    assert.equal((await state()).weapon.loaded,7);
    await press('r');
    let frame=0;
    for(const [name,progress] of [['reach',.18],['extract',.32],['insert',.64],['seat',.79]]){
      while((await state()).weapon.actionProgress<progress && frame++<180)await tick(1);
      assert.equal((await state()).weapon.action,'reloading');
      await screenshot('reload-'+name);
    }
    await tick(100);
    assert.equal((await state()).weapon.loaded,8);
    assert.equal((await state()).weapon.reserve,14);
    for (const [item, marks] of [['medkit',[21,46,86,126]],['healing-injector',[20,53,94,149]]]){
      await press('Escape');
      if(await page.locator('#creative-toggle').getAttribute('aria-pressed')==='false'){
        await click('#creative-toggle');
        if(await page.locator('#creative-flight').isChecked())await click('#creative-flight');
      }
      await page.selectOption('#creative-item',item);
      await click('#creative-give');
      await click('#primary');await tick();
      const entry=(await state()).backpack.find(e=>e.item===item);
      assert.ok(entry,item);
      await press('Tab');
      const tile=page.locator('[data-entry="'+entry.id+'"]').first();
      await tile.evaluate(button=>button.click());
      const use=page.getByRole('button',{name:'使用',exact:true});
      await use.evaluate(button=>button.click());
      await page.waitForFunction(()=>raidQA.state().locked,undefined,{polling:25});
      let elapsed=0;
      for(const mark of marks){
        await tick(mark-elapsed-1);
        await screenshot(item+'-'+mark);
        assert.match(await page.locator('#weapon-action').textContent(), /%/);
        elapsed=mark;
      }
      await tick(80);
      await press('Escape');
      await click('#creative-toggle');
      await click('#primary');await tick();
    }
    assert.deepEqual(errors,[]);
    await writeFile(path.join(output,'report.json'),JSON.stringify({errors,pointerLock:'simulated'},null,2));
    console.log('Dusk reload and medical poses captured.');
  }else if(process.argv.includes('--container-pass')){
    const press=async key=>{await page.keyboard.down(key);await tick(1);await page.keyboard.up(key);await tick(1);};
    const ammo=async()=>page.locator('.ammo-count strong, .ammo-count small').allTextContents();
    await pose([-141,-.8,34],Math.PI);
    assert.deepEqual(await ammo(),['08','15']);
    await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mousedown',{button:0})));
    await tick(1);
    await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mouseup',{button:0})));
    await tick(30);
    assert.deepEqual(await ammo(),['07','15']);
    await press('r');
    await tick(36);
    assert.deepEqual(await ammo(),['07','15']);
    assert.equal((await state()).weapon.action,'reloading');
    await tick(65);
    assert.deepEqual(await ammo(),['08','14']);
    assert.equal((await state()).backpack.filter(t=>t.item==='pistol-ammo').reduce((n,t)=>n+t.quantity,0),14);
    checks.push({partialReload:await ammo()});
    await screenshot('ammo-after-reload');

    await pose([-143,-.8,20.4]);
    await page.keyboard.down('Shift');await page.keyboard.down('w');
    for(let i=0;i<32&&(await state()).feet[2]>18.51;i++)await tick(1);
    await press('Space');await tick(4);await press('Space');
    for(let i=0;i<14&&(await state()).stance!=='climb';i++)await tick(1);
    assert.equal((await state()).stance,'climb');
    await page.keyboard.up('w');await page.keyboard.up('Shift');
    await tick(4);await screenshot('open-cargo-entrance');
    await tick(40);
    assert.ok((await state()).grounded&&Math.abs((await state()).feet[1]-1.79)<.02);
    checks.push({openCargo:(await state()).feet});

    const {createEnvironment}=await import('../src/world/environment.ts');
    const {fixtureSizes}=await import('../src/world/caseFixtures.ts');
    const {climbRoutes}=createEnvironment();
    for (const id of ['quay-service','switchyard','neighborhood']) {
      const route=climbRoutes.find(r=>r.id===id);
      assert.ok(route,id);
      const sign=route.direction[2];
      await pose(route.from,sign>0?Math.PI:0,-.06);
      await screenshot('route-'+id);
      for(let step=0;step<3;step++){
        if(step){
          await page.keyboard.down('w');
          for(let i=0;i<40&&(route.edges[step]-(await state()).feet[2])*sign>.48;i++)await tick(1);
          await page.keyboard.up('w');
        }
        await press('Space');await tick(34);
        assert.ok((await state()).grounded&&Math.abs((await state()).feet[1]-route.tops[step])<.02,id);
      }
      checks.push({[id]:(await state()).feet});
    }
    async function openCase(id,feet){
      const t=(await state()).interactions.find(t=>t.id===id);
      assert.ok(t,id);
      if(!feet){
        const [x,y,z]=t.fixture, [,,depth]=fixtureSizes[t.search.kind];
        feet=[x+Math.sin(t.yaw)*(depth/2+1.12),y,z+Math.cos(t.yaw)*(depth/2+1.12)];
      }
      const delta=[t.position[0]-feet[0],t.position[1]-feet[1]-1.65,t.position[2]-feet[2]];
      await pose(feet,Math.atan2(-delta[0],-delta[2]),Math.atan2(delta[1],Math.hypot(delta[0],delta[2])));
      assert.ok((await page.locator('#prompt').textContent()).includes(t.label),id);
      await press('f');
      await page.locator('#backpack-panel:visible').waitFor();
      assert.equal(await page.locator('#container-title').textContent(),t.label);
      await tick(186);
      assert.ok((await state()).searched.includes(id),id);
      await screenshot('searched-'+id);
      await page.locator('#bag-close').evaluate(button=>button.click());await tick();
      await page.waitForFunction(()=>raidQA.state().locked);
      if(t.fixture)await screenshot('opened-'+id);
      checks.push({[id]:(await state()).containers.find(t=>t.id===id).entries.length});
    }
    await openCase('ship-cabin-a',[-203.6,.7,-51.18]);
    await openCase('ship-cabin-a-wardrobe');
    await openCase('pharmacy-aid-station');
    await openCase('warehouse-side-bin');
    assert.deepEqual(errors,[]);
    await writeFile(path.join(output,'report.json'),JSON.stringify({checks,errors,pointerLock:'simulated'},null,2));
    console.log('Container, traversal, placement and ammo HUD browser checks passed.');
  }else if(process.argv.includes('--audit')){
    const {streetPlans,isStreetBuilding}=await import('../src/world/portBlocks.ts');
    const window=streetPlans.filter(isStreetBuilding).flatMap(plan=>plan.edges)
      .find(edge=>!edge.passage&&!edge.other&&edge.cell.room==='a'&&edge.nz===1&&edge.z>70);
    assert.ok(window);
    const views=[
      ['ship-reception',[-192.9,.7,-60.6],[-201,-64]],
      ['ship-cabin-a',[-195,.7,-49.55],[-202.8,-52.7]],
      ['ship-cabin-b',[-195,.7,-41.55],[-202.8,-44.7]],
      ['ship-cabin-c',[-195,.7,-33.55],[-201,-36.7]],
      ['ship-cabin-d',[-214.5,.7,-51.2],[-222.3,-57.2]],
      ['ship-cabin-e',[-214.5,.7,-34],[-222.3,-41.2]],
      ['ship-galley',[-214.55,.7,-84],[-224,-86.8]],
      ['ship-dining',[-213.6,.7,-67],[-224.6,-67]],
      ['ship-lounge',[-192.8,.7,-21.85],[-201,-25]],
      ['ship-theater',[-213,.7,-16],[-224,-16]],
      ['ship-medical',[-193.85,.7,-9],[-196.9,-10.9]],
      ['ship-luggage',[-194,.7,1.5],[-198,-.8]],
      ['ship-laundry',[-213.7,.7,7],[-220,10]],
      ['ship-crew-mess',[-213.7,.7,25],[-222,27.6]],
      ['ship-bulk-storage',[-213.7,.7,37],[-221,35.2]],
      ['ship-forward-lounge',[-192.6,.7,-83],[-198.8,-86.8]],
      ['ship-aft-office',[-194,.7,23],[-201.1,23.3]],
      ['ship-aft-quarters',[-194,.7,36],[-199.1,33.8]],
      ['ship-midship-stair',[-202,.7,1.7],[-202,-10]],
      ['ship-bow-stair',[-188,.7,-71.4],[-188,-85]],
      ['ship-upper-service',[-194.5,4.1,-59],[-200.8,-60]],
      ['ship-upper-promenade',[-188.4,4.1,-23],[-199.4,-35]],
      ['ship-upper-library',[-222.2,4.1,-62.9],[-224.2,-53]],
      ['ship-upper-cafe',[-212.3,4.1,-32.8],[-224,-33]],
      ['ship-upper-ballroom',[-197.3,4.1,22],[-215,25.3]],
      ['ship-upper-fitness',[-197.6,4.1,34],[-211.4,31.5]],
      ['ship-sun-deck',[-221.5,7.65,27.3],[-200.5,28.9]],
      ['port-terminal',[-138.8,0,-77.1],[-136,-89]],
      ['port-cargo-and-crane',[-126.3,1.2,27],[-148,15]],
      ['logistics-warehouse',[-5.7,.4,18.7],[-.3,6.5]],
      ['north-customs',[-129.2,8,-179],[-145,-176.5]],
      ['east-plant', [140.5,3.2,-38],[120,-52]],
      ['research-entry',[40.5,10,-139],[31,-161]],
      ['research-b1',[40.5,4.5,-153.5],[33.2,-165]],
      ['south-inn-approach',[90,0,142.18],[102.5,140]],
      ['south-pharmacy',[-66,1.6,143.2],[-72,135.5]],
      ['south-residence',[-129,residentialPad.height,134.5],[-140,134.5]],
      ['dock-workshop',[-162,0,25],[-166,33]],
      ['freight-sortation',[-78,0,13],[-82,-7]],
      ['logistics-offices',[10,0,-20],[5.3,-19]],
      ['western-foothill-road',[-106,0,-108],[-90,-107]],
      ['northern-civic-exterior',[-118,0,-153],[-143,-185]],
      ['south-community-clinic',[36,communityPad.height,121.5],[47.3,121]],
      ['south-community-waiting',[37.2,communityPad.height,128.6],[44,131]],
      ['south-transit',[133.3,transitPad.height,122],[141,127]],
      ['south-market',[-68,0,115],[-73,112.4]],
      ['south-parking',[197,parkingPad.height,131],[205,139]],
      ['east-switchgear',[127,0,-7],[136,-4]],
      ['east-control-room',[203,0,-28],[194,-33]],
      ['research-observation',[84,observationPad.height,-140],[88,-147]],
      ['research-annex',[197,archivePad.height,-147],[190,-143]],
      ['southern-street',[-52,0,140],[-49,144]],
      ['street-recessed-window',[window.x+2.1,0,window.z+4.5],[window.x,window.z]],
      ['cargo-pallets',[-95.4,0,39.6],[-97,36]],
      ['cable-carrier',[-52,0,140],[-49,143]],
      ['residence-seating',[-131.5,residentialPad.height,125.5],[-130.3,128.13]],
      ['inn-bunk-room',[93.6,innUpperY,117.5],[92.55,115.1]],
      ['transit-cafe',[153.35,transitPad.height,123.35],[157.8,126.3]],
      ['research-upper-workstation',[24.5,researchUpperY,-161.8],[22.4,-165]],
    ];
    const placementViews=[
      ['logistics-meeting-room',[15.16,0,-20.85],[15.16,-24.18]],
      ['market-storefront',[-73.5,0,120.1],[-75.2,117]],
      ['street-shelter',[10,0,148],[10,143]],
      ['ship-reception-crossing',[-194.1,.7,-61.22],[-204.5,-61.22]],
    ];
    const detailViews=[
      ['archive-file-racks',[193.6,archivePad.height,-147.5],[195.9,-144.6]],
      ['research-connector',[145,archivePad.height,-150.1],[184,-150.1]],
      ['pharmacy-treatment-partition',[-66.2,1.6,141.25],[-62.1,141.04]],
      ['ship-fitness-close',[-202.7,4.1,33.65],[-203.8,30.65]],
    ];
    const selectedViews=process.argv.includes('--placement-focus')?placementViews:
      process.argv.includes('--room-focus')?views.slice(-4):
      process.argv.includes('--detail-focus')?detailViews:[...views,...placementViews,...detailViews];
    for(const [name,feet,[x,z]] of selectedViews){
      await pose(feet,Math.atan2(feet[0]-x,feet[2]-z),-.065);
      await screenshot(name);
    }
    await checkClimb('seafarers-inn-side-rail',[97.34,0,144.38],-Math.PI/2,1.302);
    await checkClimb('residential-stair-rail',[-139.35,residentialPad.height+3.2*8.35/11,132.17],Math.PI,residentialPad.height+3.2);
    const rampZ=20.42, rampY=4.1+(rampZ-10)*(7.65-4.1)/15;
    await pose([-222,rampY,rampZ],Math.PI/2);
    await page.keyboard.down('w');await tick(48);await page.keyboard.up('w');
    const guarded=await state();
    assert.ok(guarded.grounded&&guarded.feet[0]>-223.65,JSON.stringify(guarded.feet));
    checks.push({sunRampGuard:guarded.feet});
    assert.deepEqual(errors,[]);
    await writeFile(path.join(output,'report.json'),JSON.stringify({views:selectedViews,checks,errors,pointerLock:'simulated'},null,2));
    console.log(`Captured ${selectedViews.length} scene audit views.`);
  }else{
  // Viewpoints use the QA camera for visual evidence only. Travel below uses normal
  // movement input, without teleporting across the bridge or staircase.
  await pose([-164,0,-54],Math.PI/2,.06);await screenshot('01-shore-ship');
  await pose([-164.7,0,-48],Math.PI/2,0);await page.keyboard.down('w');await tick(315);await page.keyboard.up('w');await tick(6);const boarded=await state();assert.ok(boarded.feet[0]<-186.5&&boarded.feet[0]>-190,JSON.stringify(boarded.feet));assert.ok(Math.abs(boarded.feet[1]-.7)<.06);checks.push({boarded:boarded.feet});
  await pose([-188.1,.7,-44.5],0,-.03);await screenshot('02-cabin-corridor');
  await pose([-195,.7,-61],Math.PI/2,0);await screenshot('03-reception');
  await pose([-194,.7,-50],Math.PI/2,-.04);await screenshot('04-cabin');
  await pose([-194,.7,-22],Math.PI/2,0);await screenshot('05-lounge');
  await pose([-202,.7,1.4],0,.12);await page.keyboard.down('w');await tick(205);await page.keyboard.up('w');await tick(6);const upper=await state();assert.ok(upper.feet[2]<-13&&Math.abs(upper.feet[1]-4.1)<.08,JSON.stringify(upper.feet));checks.push({upper:upper.feet});await screenshot('06-upper-deck');
  await pose([-188,4.1,-39],Math.PI/2,.01);await screenshot('07-upper-terrace');
  await pose([-141,0,-83],Math.PI/2,.0);await screenshot('08-terminal');
  await pose([-143,-.8,18.1],0,.02);await screenshot('09-open-container');
  await pose([-188,.7,0],-Math.PI/2,0);await page.keyboard.down('w');await tick(320);await page.keyboard.up('w');await tick(6);const returned=await state();assert.ok(returned.feet[0]>-166&&Math.abs(returned.feet[1])<.08,JSON.stringify(returned.feet));checks.push({returned:returned.feet});
  await page.keyboard.press('m');await tick(10,true);await screenshot('10-map');await page.keyboard.press('m');await tick(8);
  await pose([-161,27,-112],2.64,-.22);await screenshot('11-expanded-ship-overview');
  await pose([-212.8,.7,-67],Math.PI/2,0);await screenshot('12-dining-room');
  await pose([-212.8,.7,-16],Math.PI/2,0);await screenshot('13-screening-room');
  await pose([-188,.7,-70],0,0);await page.keyboard.down('w');await tick(248);await page.keyboard.up('w');await tick(6);const bow=await state();assert.ok(Math.abs(bow.feet[1]-4.1)<.08&&bow.feet[2]<-87,JSON.stringify(bow.feet));checks.push({bowStair:bow.feet});
  await pose([-222,4.1,9],Math.PI,.08);await page.keyboard.down('w');await tick(242);await page.keyboard.up('w');await tick(7);const sun=await state();assert.ok(Math.abs(sun.feet[1]-7.65)<.08&&sun.feet[2]>25,JSON.stringify(sun.feet));checks.push({sunDeck:sun.feet});await screenshot('14-third-deck');
  await pose([-188,4.1,22],Math.PI/2,0);await screenshot('15-upper-hall');
  await pose([-115,0,-107],0,.02);await screenshot('16-north-slope');await page.keyboard.down('w');await tick(875);await page.keyboard.up('w');await tick(8);const terrace=await state();assert.ok(terrace.feet[2]<-166&&Math.abs(terrace.feet[1]-8)<.08,JSON.stringify(terrace.feet));checks.push({terrace:terrace.feet});await screenshot('17-north-highland');
  await pose([-124,8,-179],Math.PI/2,0);await screenshot('18-customs-hall');
  await pose([-108,residentialPad.height+1.8,134.5],Math.PI/2,.06);await screenshot('19-residential-row');
  await pose([-129,residentialPad.height,134.5],Math.PI/2,0);await screenshot('20-residential-interior');
  await pose([-88,20,-133],.63,-.26);await screenshot('21-north-terrace-overview');
  await pose([-22,26,80],-2.78,-.15);await screenshot('22-guideway-south');
  await pose([-19,25,-160],-.34,-.13);await screenshot('23-guideway-north');
  await pose([-214.8,.7,-64.25],1.45,-.08);await screenshot('24-dining-booths');
  await pose([-214.55,.7,-84],1.22,-.09);await screenshot('25-galley');
  await pose([-223.1,4.1,-62.8],2.95,-.06);await screenshot('26-upper-library');
  await pose([-212.35,4.1,-32.8],1.58,-.08);await screenshot('27-upper-cafe');
  await pose([-196.6,4.1,22],1.83,-.04);await screenshot('28-upper-ballroom');
  for (const [name,feet,yaw,top] of [
    ['cold-chain-slope',[25.57,0,15],-Math.PI/2,15*3.6/22],
    ['open-container-side',[-144.7,-.8,15],-Math.PI/2,1.79],
  ]) {
    await checkClimb(name,feet,yaw,top);
  }
  assert.deepEqual(errors,[]);await writeFile(path.join(output,'report.json'),JSON.stringify({checks,errors,pointerLock:'simulated'},null,2));console.log('Harbor/Civic browser: bridges, three decks, grade and scene views passed.');
  }
}finally{await browser.close();}
