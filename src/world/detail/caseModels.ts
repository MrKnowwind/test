import * as THREE from 'three';
import { box, cylinder, mergeRigidDetails } from './geometry.ts';
import { enamel, emissive, finish } from './materialLibrary.ts';
import type { CaseKind } from '../../raid/loot.ts';

const dark=enamel(0x293d4c), steel=finish(0xa7bcc1,'metal'), white=enamel(0xdceae3),
  rubber=enamel(0x43525b), wood=finish(0xb68c61,'wood'), woodDark=finish(0x795c49,'wood'),
  orange=enamel(0xe0a159), red=enamel(0xca716b), blue=enamel(0x699bb0),
  green=enamel(0x769b87), glass=enamel(0x79b8ba), light=emissive(0x8affdc,.55), idle=enamel(0x64767a);

const cabinets=[finish(0x91aaa0,'panel'),finish(0x6c8fa8,'panel'),finish(0xdceae3,'panel')];
const frameMetal=finish(0x838c61,'panel'), canvas=finish(0x537c82,'fabric');
const cabinetTrim=finish(0x536c69,'paint'), carton=finish(0xc3a274,'cardboard');

export function makeStorageCabinet(width:number,height:number,depth:number,variant=0,opened=false) {
  const root=new THREE.Group();
  const shell=cabinets[variant%cabinets.length];
  const w=width/1.56,h=height/2.15,d=depth/.68;
  const piece=(parent:THREE.Object3D,mat:THREE.Material,x:number,y:number,z:number,a:number,b:number,c:number)=>
    box(parent,mat,a*w,b*h,c*d,x*w,y*h,z*d,Math.min(.012,a*w*.18,b*h*.18,c*d*.18));
  const base=(mat:THREE.Material,x:number,y:number,z:number,a:number,b:number,c:number)=>piece(root,mat,x,y,z,a,b,c);
  base(shell,0,1.08,-.30,1.49,1.99,.055);
  for(const x of [-.716,.716]){
    base(shell,x,1.08,0,.065,1.99,.63);
    base(cabinetTrim,x*.96,1.08,.30,.065,1.96,.050);
    for(const z of [-.23,.23])base(dark,Math.sign(x)*.59,.054,z,.17,.108,.15);
  }
  base(cabinetTrim,0,.15,0,1.53,.084,.65);
  base(shell,0,2.096,0,1.52,.070,.66);
  for(const y of [.24,.71,1.19,1.67]){
    base(cabinetTrim,0,y,-.012,1.37,.044,.58);
    base(steel,0,y,.275,1.37,.054,.029);
  }
  for(const side of [-1,1]){
    const door=new THREE.Group();
    door.position.set(side*.685*w,0,.31*d);
    const x=-side*.342;
    const p=(mat:THREE.Material,x:number,y:number,z:number,a:number,b:number,c:number)=>piece(door,mat,x,y,z,a,b,c);
    p(shell,x,1.14,.017,.678,1.74,.049);
    for(const edge of [-1,1]){
      p(cabinetTrim,x+edge*.317,1.14,.047,.032,1.73,.016);
      p(cabinetTrim,x,1.14+edge*.845,.047,.66,.039,.016);
    }
    for(const row of [.46,1.79])for(let i=0;i<4;i++)p(dark,x,row+i*.039,.048,.39,.017,.010);
    p(steel,x,1.57,.05,.235,.071,.013);
    p(cabinetTrim,-side*.55,1.14,.055,.10,.24,.015);
    for(const y of [1.06,1.22])p(orange,-side*.55,y,.082,.067,.039,.050);
    p(orange,-side*.55,1.14,.104,.049,.182,.033);
    for(const y of [.41,1.88])p(steel,0,y,.056,.060,.105,.044);
    if(opened)door.rotation.y=side*1.62;
    root.add(door);
    door.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=true;});
    mergeRigidDetails(door);
  }
  if(opened)for(const [x,y,w,h,mat] of [[-.35,.264,.57,.32,frameMetal],[.36,.264,.55,.31,carton],
    [-.33,.735,.59,.26,white],[.32,.735,.49,.30,carton],[0,1.215,1.03,.27,blue],[-.34,1.695,.53,.22,green]] as const){
    base(mat,x,y+h/2,.01,w,h,.41);
    base(cabinetTrim,x,y+h-.013,.013,w+.014,.035,.411);
    base(dark,x,y+h*.57,.222,w*.29,.038,.012);
  }
  root.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=true;});
  mergeRigidDetails(root);
  return root;
}

/** +Z is the access side. All moving parts are modelled around their physical hinge or slide. */
export function makeCaseModel(kind:CaseKind, tabletop:boolean, variant=0) {
  const root=new THREE.Group();
  const mechanisms:(()=>void)[]=[];
  let parent=root;
  let w=.51,d=.32,h=.25;
  const b=(mat:THREE.Material,width:number,height:number,depth:number,x=0,y=height/2,z=0,r=.012)=>
    box(parent,mat,width,height,depth,x,y,z,Math.min(r,width*.2,height*.2,depth*.2));
  function assembly(x:number,y:number,z:number,draw:()=>void) {
    const part=new THREE.Group();
    part.name='case-moving-part';
    part.position.set(x,y,z);
    root.add(part);
    parent=part;
    draw();
    parent=root;
    return part;
  }
  function handle(width:number,y:number,z:number,x=0,mat=dark) {
    b(mat,width,.022,.023,x,y,z,.005);
    for(const dx of [-width*.39,width*.39])b(mat,.017,.034,.029,x+dx,y,z-.009,.004);
  }
  function frame(color:THREE.Material,sides:boolean) {
    b(dark,w-.025,.032,d-.020,0,.016);
    b(color,w,.039,d,0,.049);
    b(color,w,.034,d,0,h-.017);
    b(color,w-.030,h-.075,.026,0,h*.50,-d/2+.016);
    if(sides)for(const x of [-w/2+.016,w/2-.016])b(color,.032,h-.072,d-.034,x,h*.51);
  }
  function shelf(y:number,material=dark) {
    b(material,w-.070,.024,d-.054,0,y,-.012);
    b(steel,w-.075,.013,.017,0,y+.005,d/2-.033,.002);
  }
  function cabinet(color:THREE.Material, rows:number, doors='plain') {
    frame(color,true);
    for(let row=1;row<=rows;row++)shelf(.06+(h-.09)*row/(rows+1));
    const double=(doors==='medical'&&!tabletop)||doors==='cabinet', panels=double?2:1;
    for(let i=0;i<panels;i++){
      const side=i===0?1:-1, width=(w-.025)/panels;
      const door=assembly(side*(-w/2+.010),0,d/2+.007,()=>{
        const x=side*(width/2+.002);
        b(color,width-.005,h-.071,.027,x,h*.51,0,.009);
        handle(.075,h*.49,.027,side*(width-.081));
        for(const y of [h*.22,h*.76])b(steel,.028,.034,.028,side*.007,y,.016,.003);
        if(doors==='medical'||doors==='aid'){
          b(red,width*.74,.072,.010,x,h*.69,.018);
          b(white,.046,.012,.007,x,h*.69,.025,.001);
          b(white,.012,.045,.007,x,h*.69,.030,.001);
          if(doors==='aid')b(glass,width*.52,h*.23,.014,x,h*.39,.020,.007);
        } else if(doors==='safe'){
          cylinder(parent,steel,h*.16,.025,x-width*.19,h*.62,.028,16).rotation.x=Math.PI/2;
          cylinder(parent,dark,h*.091,.031,x-width*.19,h*.62,.042,16).rotation.x=Math.PI/2;
          for(const dy of [0,.035,.070])b(glass,.035,.014,.009,x-width*.17,h*.30+dy,.025,.002);
        } else if(doors==='cold'){
          b(glass,width*.62,h*.37,.014,x,h*.69,.020,.006);
          for(let j=0;j<4;j++)b(dark,.031,.010,.006,x-.065+j*.043,h*.18,.018,.001);
        } else if(doors==='locker'){
          for(let j=0;j<3;j++)b(dark,width*.45,.011,.006,x,h*.83-j*.023,.019,.002);
        } else if(doors==='panel'){
          b(dark,width*.66,h*.35,.014,x-side*.012,h*.69,.019);
          b(glass,width*.51,h*.20,.009,x-side*.012,h*.70,.027);
          for(const dx of [-.057,0,.057])cylinder(parent,dx===0?orange:green,.012,.010,x+dx,h*.32,.024,10).rotation.x=Math.PI/2;
        } else {
          for(const y of [h*.24,h*.77])b(steel,width*.67,.022,.012,x,y,.021);
        }
      });
      mechanisms.push(()=>{door.rotation.y=-side*Math.PI*.58;});
    }
  }
  function drawers(color:THREE.Material,rows:number,labels:boolean) {
    frame(color,true);
    const rowHeight=(h-.084)/rows;
    for(let i=0;i<rows;i++){
      const y=.055+rowHeight*(i+.5), height=rowHeight-.012;
      const drawer=assembly(0,y,0,()=>{
        b(dark,w-.070,.013,d-.056,0,-height/2+.012);
        for(const x of [-w/2+.052,w/2-.052])b(steel,.021,height*.59,d-.056,x,-height*.15);
        b(steel,w-.064,height*.59,.017,0,-height*.15,-d/2+.035);
        b(color,w-.030,height,.026,0,0,d/2+.005,.005);
        handle(w*.29,0,d/2+.029,labels?.035:0);
        if(labels)b(white,.062,.023,.009,-w*.27,0,d/2+.022,.002);
      });
      if(i===rows-1 || (!tabletop&&i===0))mechanisms.push(()=>{drawer.position.z=d*(i===0?.27:.53);});
    }
  }
  function chest(color:THREE.Material,lidColor:THREE.Material,style:CaseKind) {
    b(dark,w-.026,.033,d-.024,0,.0165);
    b(color,w,.035,d,0,.042);
    const sideHeight=h-.068, y=.06+sideHeight/2;
    for(const x of [-w/2+.019,w/2-.019])b(color,.038,sideHeight,d,x,y);
    for(const z of [-d/2+.016,d/2-.016])b(color,w-.069,sideHeight,.032,0,y,z);
    for(const x of [-w*.31,w*.31]){
      b(dark,.035,.052,.017,x,h*.72,d/2+.010,.004);
      b(steel,.026,.019,.016,x,h*.72+.007,d/2+.019,.003);
    }
    if(style==='crate')for(const x of [-w*.36,w*.36])b(woodDark,.038,h-.045,d+.016,x,(h-.045)/2);
    if(style==='tool'||style==='carrier')for(const x of [-w*.43,w*.43])b(rubber,.027,h*.74,d+.014,x,h*.45);
    if(style==='carrier')b(glass,w*.55,.080,.012,0,h*.48,d/2+.007);
    if(style==='tin')handle(.16,h*.48,d/2+.020);
    if(style==='duffel')for(const x of [-w*.29,w*.29]){
      b(dark,.039,h*.78,.023,x,h*.48,d/2+.012,.007);
      b(steel,.047,.033,.031,x,h*.57,d/2+.027,.005);
    }
    if(style==='bin')for(const x of [-w*.37,0,w*.37])b(blue,.033,h*.72,.025,x,h*.46,d/2+.008,.008);
    const lid=assembly(0,h-.009,-d/2+.016,()=>{
      b(lidColor,w+.014,.032,d+.012,0,0,d/2-.016,.007);
      for(const x of [-w*.31,w*.31])b(steel,.049,.019,.043,x,.005,-.008,.003);
      if(style==='crate')for(const x of [-w*.36,w*.36])b(woodDark,.038,.017,d+.015,x,.017,d/2-.016);
      if(style==='tool'||style==='carrier')handle(w*.31,.029,d/2-.016,0,steel);
      if(style==='duffel'){
        b(canvas,w*.91,.067,d*.92,0,.026,d/2-.018,.031);
        handle(w*.32,.067,d/2-.018,0,dark);
      }
    });
    mechanisms.push(()=>{lid.rotation.x=-Math.PI*.49;});
  }
  switch(kind){
    case 'tin': w=.46;d=.26;h=.20;chest(green,green,kind);break;
    case 'medical': w=tabletop?.43:.65;d=tabletop?.25:.40;h=tabletop?.25:.78;cabinet(white,tabletop?1:2,kind);break;
    case 'tool': w=.53;d=.31;h=.22;chest(variant%2?orange:red,dark,kind);break;
    case 'drawers': w=tabletop?.45:.56;d=tabletop?.27:.38;h=tabletop?.27:.72;drawers(variant%2?wood:blue,tabletop?2:3,false);break;
    case 'crate': w=tabletop?.49:.73;d=tabletop?.32:.48;h=tabletop?.28:.44;chest(variant%3?wood:green,variant%3?wood:green,kind);break;
    case 'locker': w=tabletop?.42:.55;d=tabletop?.29:.40;h=tabletop?.37:.91;cabinet(blue,tabletop?1:2,kind);break;
    case 'cold': w=tabletop?.43:.63;d=tabletop?.29:.44;h=tabletop?.27:.80;cabinet(white,tabletop?1:2,kind);break;
    case 'panel': w=tabletop?.44:.60;d=tabletop?.24:.39;h=tabletop?.27:.67;cabinet(steel,1,kind);break;
    case 'files': w=tabletop?.46:.64;d=tabletop?.30:.42;h=tabletop?.34:.87;drawers(steel,tabletop?3:4,true);break;
    case 'cage': {
      w=tabletop?.52:.76;d=tabletop?.34:.51;h=tabletop?.34:.57;
      b(wood,w,.06,d);
      for(const x of [-w/2+.014,w/2-.014])for(const y of [.087,h-.014])b(steel,.023,.026,d,x,y);
      for(const y of [.085,h-.014])b(steel,w,.026,.023,0,y,-d/2+.012);
      for(let i=0;i<6;i++)b(steel,.019,h-.074,.023,-w/2+.013+i*(w-.026)/5,h/2+.028,-d/2+.012);
      for(const x of [-w/2+.014,w/2-.014])for(const z of [-d*.28,0,d*.28])b(steel,.024,h-.075,.020,x,h/2+.029,z);
      const gate=assembly(-w/2+.014,0,d/2-.009,()=>{
        for(const y of [.087,h-.014])b(steel,w-.015,.025,.023,w/2-.013,y);
        for(let i=0;i<6;i++)b(steel,.023,h-.076,.021,i*(w-.028)/5,h/2+.027);
        handle(.085,h*.53,.018,w*.80);
      });
      mechanisms.push(()=>{gate.rotation.y=-Math.PI*.60;});
      break;
    }
    case 'carrier': w=.45;d=.35;h=.32;chest(dark,steel,kind);break;
    case 'duffel': w=.57;d=.29;h=.26;chest(canvas,canvas,kind);break;
    case 'safe': w=.44;d=.39;h=.46;cabinet(dark,1,kind);break;
    case 'cabinet': w=.76;d=.37;h=1.09;cabinet(green,3,kind);break;
    case 'bin': w=.58;d=.46;h=.42;chest(blue,orange,kind);break;
    case 'aid': w=.53;d=.31;h=tabletop?.39:.94;cabinet(white,2,kind);break;
  }
  const indicator=b(light,.038,.018,.012,w*.35,.044,d/2+.018,.003);
  root.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;}});
  mergeRigidDetails(root,[indicator]);
  let opened=false;
  return {root,indicator,open(){
    if(opened)return false;
    opened=true;
    for(const move of mechanisms)move();
    indicator.material=idle;
    return true;
  }};
}
