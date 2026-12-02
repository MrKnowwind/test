import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { addSearchContainers } from '../src/app/containers.ts';
import { createRendering } from '../src/app/rendering.ts';
import { caseTypes, type CaseKind } from '../src/raid/loot.ts';
import { makeCaseModel, makeStorageCabinet } from '../src/world/detail/caseModels.ts';
import { finish } from '../src/world/detail/materialLibrary.ts';
import { createEnvironmentAsync } from '../src/world/environment.ts';
import { createFirstMap } from '../src/world/firstMap.ts';

type Point=[number,number,number];
type View={eye:Point;target:Point;indoor?:boolean;underground?:boolean};
const views:{name:string;angles:[View,View]}[]=[
  {name:'极光药局',angles:[
    {eye:[-66,3.25,143.2],target:[-72,2.85,135.5],indoor:true},
    {eye:[-53.9,4.1,156.8],target:[-67.5,3.5,138.2]},
  ]},
  {name:'物流仓库',angles:[
    {eye:[-5.7,2.05,18.7],target:[-.3,2.2,6.5],indoor:true},
    {eye:[-2.25,2.15,-3.65],target:[-12.8,1.8,11.5],indoor:true},
  ]},
  {name:'邮轮客房',angles:[
    {eye:[-196.8,2.35,-44.3],target:[-202.9,1.85,-45],indoor:true},
    {eye:[-216,2.35,-56.1],target:[-222.7,1.65,-58.1],indoor:true},
  ]},
  {name:'货运码头',angles:[
    {eye:[-127,5,28],target:[-148,.5,7]},
    {eye:[-163,5,-40],target:[-206,2,-48]},
  ]},
  {name:'东部厂区',angles:[
    {eye:[140,5.3,-34],target:[129,3,-51]},
    {eye:[183,4,-13],target:[194,2,-27]},
  ]},
  {name:'科研区与 B1',angles:[
    {eye:[42,12.4,-140],target:[26,12,-161]},
    {eye:[40.5,6.15,-153.5],target:[33.2,5.9,-165],indoor:true,underground:true},
  ]},
  {name:'南部街区',angles:[
    {eye:[81,6,142],target:[97,3,124]},
    {eye:[-76,3,124],target:[-66,1.5,111]},
  ]},
];
const caseLabels:Record<CaseKind,string>={
  tin:'储物铁箱',medical:'医疗柜',tool:'工具箱',drawers:'储物抽屉',crate:'货运箱',locker:'立柜',
  cold:'冷藏柜',panel:'仪器柜',files:'文件柜',cage:'周转笼',carrier:'样品保存箱',
  duffel:'旅行软包',safe:'贵重品保险柜',cabinet:'双开勤务柜',bin:'翻盖周转桶',aid:'应急医疗站',
};

const canvas=document.querySelector<HTMLCanvasElement>('#scene')!;
const status=document.querySelector<HTMLElement>('#status')!;
const view=document.querySelector<HTMLSelectElement>('#view')!;
const choice=document.querySelector<HTMLSelectElement>('#case')!;
const quality=document.querySelector<HTMLSelectElement>('#quality')!;
const toggle=document.querySelector<HTMLButtonElement>('#toggle')!;

async function run(){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.97;
  renderer.autoClear=false;
  const world=new THREE.Scene();
  world.background=new THREE.Color(0xb2cde1);
  world.fog=new THREE.FogExp2(0xb2cde1,.0035);
  const camera=new THREE.PerspectiveCamera(60,1,.035,1100);
  const rendering=createRendering(renderer,world,camera,new THREE.Scene());
  const controls=new OrbitControls(camera,canvas);
  controls.enableDamping=true;
  controls.dampingFactor=.12;
  const environment=await createEnvironmentAsync(progress=>{
    status.textContent='正在生成盐港 · '+Math.round(progress*100)+'%';
    return new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  });
  const map=createFirstMap(42,environment);
  addSearchContainers(map);
  world.add(map.scene);
  const showroom=new THREE.Group();
  const platform=new THREE.Mesh(new THREE.CylinderGeometry(1.45,1.55,.15,48),finish(0x6c887d,'concrete'));
  platform.position.y=-.075;
  platform.receiveShadow=true;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(120,120),finish(0x859a97,'concrete'));
  floor.rotation.x=-Math.PI/2;
  floor.position.y=-.155;
  floor.receiveShadow=true;
  showroom.add(platform,floor);
  world.add(showroom);
  for(const [index,item] of views.entries())view.add(new Option(item.name,String(index)));
  view.add(new Option('整尺寸柜体','cabinet'));
  for(const kind of Object.keys(caseTypes) as CaseKind[])choice.add(new Option(caseLabels[kind],kind));

  let angle=0, model:THREE.Group|undefined, active:View|undefined;
  function present(){
    const example=view.value==='cabinet'||choice.value!=='';
    showroom.visible=example;
    map.scene.visible=!example;
    rendering.bindMap(example?showroom:map.scene);
    if(model){model.removeFromParent();model=undefined;}
    if(example){
      active=undefined;
      if(choice.value){
        const sample=makeCaseModel(choice.value as CaseKind,true,1);
        if(angle)sample.open();
        model=sample.root;
      }else model=makeStorageCabinet(1.56,2.15,.68,0,angle===1);
      showroom.add(model);
      const bounds=new THREE.Box3().setFromObject(model), center=bounds.getCenter(new THREE.Vector3());
      const scale=bounds.getSize(new THREE.Vector3()).length();
      camera.position.copy(center).add(new THREE.Vector3(.68,.41,1.0).multiplyScalar(scale));
      controls.target.copy(center);
      controls.minDistance=scale*.32;
      controls.maxDistance=scale*5;
      status.textContent=(choice.value?caseLabels[choice.value as CaseKind]:'整尺寸柜体')+(angle?' · 打开':' · 关闭');
      toggle.textContent=angle?'关闭展示':'打开展示';
    }else{
      const item=views[Number(view.value)];
      active=item.angles[angle];
      camera.position.set(...active.eye);
      controls.target.set(...active.target);
      controls.minDistance=.6;
      controls.maxDistance=220;
      status.textContent=item.name+' · 机位 '+(angle+1);
      toggle.textContent='切换机位';
    }
    controls.update();
  }
  function resize(){
    camera.aspect=canvas.clientWidth/Math.max(canvas.clientHeight,1);
    camera.updateProjectionMatrix();
    rendering.resize(canvas.clientWidth,canvas.clientHeight);
  }
  view.onchange=()=>{choice.value='';angle=0;present();};
  choice.onchange=()=>{angle=0;present();};
  toggle.onclick=()=>{angle=1-angle;present();};
  quality.onchange=()=>{rendering.setQuality(quality.value);resize();};
  for(const control of [view,choice,quality,toggle])control.disabled=false;
  new ResizeObserver(resize).observe(canvas);
  resize();
  present();
  renderer.setAnimationLoop(()=>{
    controls.update();
    rendering.render(active?.underground??false,active?.indoor??false);
  });
}
void run().catch(error=>{
  status.textContent='无法启动。请使用支持 WebGL 2 的桌面浏览器打开。';
  console.error(error);
});
