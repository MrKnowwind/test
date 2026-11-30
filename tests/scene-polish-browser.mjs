import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root=path.resolve(process.argv[2]??'dist');
const output=path.resolve('test-results/scene-polish');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({
  executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined,
  args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
});
const report={errors:[],checks:[],captures:[]};
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
  page.on('pageerror',error=>report.errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')report.errors.push(message.text());});
  await page.route('http://127.0.0.1:4173/**',async route=>{
    const asset=new URL(route.request().url()).pathname.slice(1)||'index.html';
    const contentType=asset.endsWith('.js')?'text/javascript':asset.endsWith('.css')?'text/css':'text/html';
    await route.fulfill({body:await readFile(path.join(root,asset)),contentType});
  });
  await page.addInitScript(()=>{
    let queue=new Map(), id=0, time, paint=true;
    window.requestAnimationFrame=callback=>{queue.set(++id,callback);return id;};
    window.cancelAnimationFrame=handle=>queue.delete(handle);
    for(const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
      const draw=WebGL2RenderingContext.prototype[key];
      WebGL2RenderingContext.prototype[key]=function(...args){if(paint)return draw.apply(this,args);};
    }
    window.tickScene=(frames,render)=>{
      time??=performance.now();
      for(let i=0;i<frames;i++){
        const callbacks=queue;
        queue=new Map();
        time+=1000/60;
        paint=render&&i===frames-1;
        for(const callback of callbacks.values())callback(time);
      }
      paint=true;
    };
  });
  const state=()=>page.evaluate(()=>window.raidQA.state());
  const tick=(n=2,render=false)=>page.evaluate(([n,render])=>window.tickScene(n,render),[n,render]);
  const pose=async (feet,yaw=0,pitch=0)=>{
    await page.evaluate(([feet,yaw,pitch])=>window.raidQA.pose(feet,yaw,pitch),[feet,yaw,pitch]);
    await tick();
  };
  async function capture(name){
    await tick(10,true);
    await page.screenshot({path:path.join(output,name+'.jpg'),quality:89,timeout:90000});
    report.captures.push(name);
  }
  async function press(key){
    await page.keyboard.down(key);
    await tick(2);
    await page.keyboard.up(key);
    await tick(2);
  }
  await page.goto('http://127.0.0.1:4173/?qa=1&seed=42',{timeout:90000});
  await page.locator('#primary:enabled').waitFor({timeout:90000});
  await page.locator('#primary').click();
  await page.waitForFunction(()=>window.raidQA.state().locked,undefined,{timeout:90000,polling:50});
  await tick();
  const scenes=[
    ['pharmacy',[-66,1.6,143.2],.67,-.06],
    ['warehouse',[-5.7,0,18.7],-.42,.01],
    ['wharf',[-130,-.8,27],.72,.015],
    ['plant',[142,0,-22],.56,.025],
    ['research',[42,9.9,-141],.65,.015],
    ['south-inn',[97,3.1,128],2.22,-.03],
    ['ship-cabin',[-196.8,.7,-43.2],1.87,-.095],
  ];
  for(const [name,feet,yaw,pitch] of scenes){await pose(feet,yaw,pitch);await capture(name);}

  await pose([-4,0,23.4]);
  await page.keyboard.down('w');
  await tick(600);
  await page.keyboard.up('w');
  await tick();
  assert.ok((await state()).feet[2]<-5.5,JSON.stringify((await state()).feet));
  report.checks.push('Walked through both warehouse doors along the loading lane.');

  const id='ship-cabin-a';
  const target=(await state()).interactions.find(t=>t.id===id);
  const [x,y,z]=target.position;
  await pose([x,.7,z+1.34],0,Math.atan2(y-.7-1.65,1.34));
  assert.match(await page.locator('#prompt').textContent(),/搜索.*客房 A/);
  await press('f');
  await page.locator('#backpack-panel:visible').waitFor();
  await tick(900);
  assert.ok((await state()).searched.includes(id));
  const entries=page.locator('#container-content .source-item.revealed');
  assert.ok(await entries.count()>0);
  for(let n=await entries.count();n>0;n--){
    await entries.first().click({modifiers:['Shift']});
    await tick();
    if(await entries.count()===n){
      await entries.first().click();
      await page.getByRole('button',{name:'丢弃',exact:true}).click();
      await tick();
    }
    assert.equal(await entries.count(),n-1);
  }
  assert.equal(await page.locator('#search-status').textContent(),'容器为空');
  await page.locator('#bag-close').click();
  await page.waitForFunction(()=>window.raidQA.state().locked,undefined,{polling:50});
  await tick();
  assert.match(await page.locator('#prompt').textContent(),/打开.*客房 A/);
  await capture('opened-case');
  await press('f');
  await page.locator('#backpack-panel:visible').waitFor();
  assert.equal(await page.locator('#search-status').textContent(),'容器为空');
  await tick(180);
  assert.equal(await entries.count(),0);
  await capture('empty-case');
  const cargo=page.locator('#carry-grids .bag-item').first();
  const stashedName=await cargo.getAttribute('aria-label');
  await cargo.click({modifiers:['Shift']});
  await tick();
  assert.equal(await entries.first().getAttribute('aria-label'),stashedName);
  await entries.first().click({modifiers:['Shift']});
  await tick();
  assert.equal(await page.locator('#search-status').textContent(),'容器为空');
  await page.locator('#bag-close').click();
  await page.waitForFunction(()=>window.raidQA.state().locked,undefined,{polling:50});
  report.checks.push('Opened, searched, drained, reopened, stored and took back an item from the same cabin case.');

  const raid=await state();
  const exit=raid.exits.find(e=>e.openForSpawnSide===raid.spawn.side&&e.requirements.length===0);
  assert.ok(exit);
  await pose(exit.position);
  await tick(380);
  assert.equal((await state()).result?.exitId,exit.id);
  report.checks.push('Completed the extraction timer and received the original raid result.');
  assert.deepEqual(report.errors,[]);
  console.log(report.checks.join('\n'));
}finally{
  await writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
}
