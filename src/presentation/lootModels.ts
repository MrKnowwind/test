import * as THREE from 'three';
import { box, cylinder, mesh, strut,mergeRigidDetails } from '../world/detail/geometry.ts';
import { itemPaint as paint,itemDecal } from './itemFinishes.ts';
import { itemSpecs, isPack, isShield, isHead, type ItemId, type PackId } from '../raid/catalog.ts';
import { makeGearModel } from './gearModels.ts';
import { makePistol, makeKnife } from './viewmodelModels.ts';
import { styleCharacter } from './celShading.ts';

// Metres, +Y up; these are also the canonical assets for every inventory portrait.
// The reusable primitives are components, not a generic fallback model.
const ink=paint(0x26394b,'rubber'), metal=paint(0xa9c6ca,'metal'), pale=paint(0xe9f0df), brass=paint(0xe6a65a,'metal'), glass=paint(0x64bec7), red=paint(0xe76f68), dark=paint(0x172c39), paper=paint(0xe5ddc7,'cardboard');
const torus=new THREE.TorusGeometry(1,.19,8,28), sphere=new THREE.SphereGeometry(1,16,12);
const prototypes=new Map<ItemId,THREE.Group>();
const packLooks: Record<PackId,readonly [number,number,number,number]> = {
  sling:[.44,.25,.18,0x469f94],daypack:[.35,.43,.23,0x6799ac],repairpack:[.51,.32,.27,0xd4904e],
  tube:[.30,.60,.30,0x849d75],school:[.40,.49,.25,0xc46c63],alpine:[.41,.66,.30,0x9475ac],longpack:[.34,.76,.25,0x546c88],
};
function pack(root:THREE.Group,id:PackId){
  const [w,h,d,color]=packLooks[id], fabric=paint(color,'fabric'),accent=paint(new THREE.Color(color).multiplyScalar(1.20),'fabric'),web=paint(0x435c62,'fabric'),edge=paint(0xb1c2b7,'fabric');
  if(id==='tube'){
    cylinder(root,fabric,d/2,h,0,d*.52,0,24).rotation.z=Math.PI/2;
    for(const s of [-1,1]){const x=s*h*.41;cylinder(root,ink,d*.52,.035,x,d*.52,0,24).rotation.z=Math.PI/2;cylinder(root,accent,d*.46,.034,s*h*.49,d*.52,0,24).rotation.z=Math.PI/2;box(root,metal,.032,.045,.035,x,d*.99,0,.005);}
    box(root,web,.25,.03,.09,0,d+.017,0,.01);box(root,ink,.21,.022,.048,0,d+.046,0,.009);box(root,web,.25,.11,.018,0,d*.52,d*.49,.012);itemDecal(root,id,.14,.07,0,d*.52,d*.51+.008,'front');return;
  }
  box(root,ink,w*.97,h*.98,d*.96,0,h*.49,-d*.012,Math.min(h*.20,.07));
  box(root,fabric,w,h*.94,d,0,h*.51,0,Math.min(h*.20,.085));
  box(root,accent,w*.88,h*.67,.028,0,h*.53,d*.49,.02);
  for(const s of [-1,1])box(root,web,.022,h*.72,.035,s*w*.44,h*.50,d*.47,.008);
  box(root,ink,w*.91,.037,d*.94,0,h*.092,0,.012);
  function pocket(x:number,y:number,width:number,height:number){
    box(root,web,width,height,.095,x,y,d/2,.027);
    box(root,fabric,width*.93,height*.87,.052,x,y-.008,d/2+.040,.018);
    box(root,ink,width*.86,.016,.014,x,y+height*.26,d/2+.070,.004);
    for(let i=0;i<Math.max(4,Math.round(width/.017));i++){const n=Math.max(4,Math.round(width/.017));box(root,edge,.006,.010,.004,x+width*.80*((i+.5)/n-.5),y+height*.26,d/2+.079,0);}
    box(root,metal,.026,.031,.013,x+width*.24,y+height*.26-.01,d/2+.083,.004);
    for(const s of [-1,1])box(root,edge,.006,height*.59,.008,x+s*width*.39,y-.01,d/2+.066,.002);
  }
  for(const side of [-1,1]){
    box(root,web,.052,h*.77,.036,side*w*.29,h*.51,-d/2,.012);
    box(root,fabric,.038,h*.32,.052,side*w*.29,h*.65,-d/2-.014,.014);
    box(root,metal,.046,.055,.023,side*w*.29,h*.22,-d/2-.024,.006);
    box(root,ink,.023,.068,.04,side*.065,h,-.018,.008);
    box(root,web,.028,h*.53,.018,side*w*.49,h*.51,0,.004);
  }
  box(root,web,.15,.027,.048,0,h+.034,-.018,.01);
  if(id==='repairpack'){
    for(const x of [-.155,0,.155])pocket(x,h*.47,.125,.18);
    box(root,ink,w*.94,.055,d+.025,0,.03,0,.012);
  }else if(id==='alpine'){
    for(const x of [-1,1])box(root,fabric,.112,.31,.20,x*w*.52,.19,0,.04);
    box(root,ink,w*.99,.118,d*1.08,0,h*.92,.011,.045);pocket(0,h*.46,w*.65,.30);
  }else if(id==='longpack'){
    for(const y of [.21,.51])box(root,ink,w*1.04,.035,d*1.04,0,y,0,.009);
    for(const x of [-.09,.09])box(root,metal,.022,.54,.018,x,.41,d/2,.008);
  }else{
    pocket(0,h*.35,w*.76,h*.46);
    if(id!=='daypack')box(root,ink,w*.89,h*.26,.084,0,h*.74,d/2,.025);
    if(id==='school')for(const x of [-.09,.09])box(root,metal,.038,.044,.025,x,h*.66,d/2+.047,.009);
  }
  itemDecal(root,id,Math.min(.15,w*.40),Math.min(.065,h*.20),0,h*.83,d/2+.035,'front','dark');
}

function build(id:ItemId){
  const root=new THREE.Group();
  const spec=itemSpecs[id], finish=spec.tag==='mechanical'||spec.tag==='nautical'?'metal':spec.tag==='documents'?'cardboard':spec.tag==='personal'?'fabric':'paint',tint=paint('art' in spec?spec.art:spec.color,finish);
  const b=(w:number,h:number,d:number,x=0,y=h/2,z=0,m=tint,bevel=.012)=>box(root,m,w,h,d,x,y,z,Math.min(bevel,w*.2,h*.2,d*.2));
  const c=(r:number,h:number,x=0,y=h/2,z=0,m=tint,sides=16)=>cylinder(root,m,r,h,x,y,z,sides);
  const ring=(r:number,x=0,y=r*.19,z=0,m=metal)=>{const o=mesh(root,torus,m,x,y,z);o.scale.set(r,r,r);o.rotation.x=-Math.PI/2;return o;};
  const bar=(r:number,length:number,x=0,y=r,z=0,m=metal)=>{const o=c(r,length,x,y,z,m);o.rotation.z=Math.PI/2;return o;};
  const ball=(w:number,h:number,d:number,x:number,y:number,z:number,m=tint)=>{const o=mesh(root,sphere,m,x,y,z);o.scale.set(w,h,d);return o;};
  const line=(x1:number,z1:number,x2:number,z2:number,y:number,w:number,m=metal)=>strut(root,m,new THREE.Vector3(x1,y,z1),new THREE.Vector3(x2,y,z2),w,w);
  const label=(w:number,d:number,y:number,x=0,z=0,m=pale)=>b(w,.003,d,x,y,z,m,0);
  const screws=(w:number,d:number,y:number)=>{for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])c(.009,.005,x,y,z,metal,8);};
  const screen=(w:number,d:number,y:number,x=0,z=0)=>{b(w,.012,d,x,y,z,ink);b(w*.83,.005,d*.72,x,y+.008,z,glass,.002);itemDecal(root,id,w*.76,d*.62,x,y+.011,z,'top','screen');};
  const booklet=(w:number,d:number,h:number,m=tint)=>{b(w*.94,h,d*.94,0,h/2,0,paper);b(w,.009,d,0,h+.005,0,m);b(w,.009,d,0,.003,0,m);b(.018,h+.012,d,-w*.46,(h+.012)/2,0,m);for(let i=1;i<5;i++)b(w*.89,.0018,d*.012,0,h*i/5,d*.47+.002,metal,0);for(const z of [-d*.35,0,d*.35])b(.026,.004,.017,-w*.43,h+.012,z,ink,.002);itemDecal(root,id,w*.50,d*.27,w*.07,h+.011,-d*.24,'top');};
  const packet=(w:number,d:number,h:number,m=tint)=>{b(w,h,d,0,h/2,0,m,.025);for(const z of [-d*.44,d*.44]){b(w*.93,.008,.023,0,h+.004,z,metal);for(let i=0;i<8;i++)b(.004,.004,.018,w*.77*((i+.5)/8-.5),h+.010,z,ink,0);}for(const x of [-w*.45,w*.45])b(.006,.005,d*.76,x,h+.004,0,pale,0);itemDecal(root,id,w*.68,d*.46,0,h+.008,0,'top');};
  const device=(w:number,d:number,h:number,m=tint)=>{b(w,h,d,0,h/2,0,ink);b(w*.98,.019,d*.97,0,h*.22,0,metal,.008);b(w*.96,.027,d*.94,0,h+.009,0,m);screws(w*.76,d*.72,h+.025);for(const x of [-w*.36,w*.36])b(.018,h*.36,.014,x,h*.42,d*.505,metal,.003);itemDecal(root,id,w*.43,h*.39,0,h*.54,d*.503+.002,'front','dark');};
  const vial=(r:number,h:number,m=tint)=>{c(r,h,0,h/2,0,m,24);for(const y of [.013,h-.014])c(r*1.08,.026,0,y,0,metal,24);c(r*1.04,.035,0,h+.016,0,ink,24);for(let i=0;i<12;i++){const a=i*Math.PI/6,bt=b(.007,.024,.009,Math.sin(a)*r*1.04,h+.016,Math.cos(a)*r*1.04,metal,.002);bt.rotation.y=a;}b(.018,h*.57,.006,-r*.35,h*.51,r*.94,pale);itemDecal(root,id,r*1.22,h*.36,0,h*.53,r*1.015+.003,'front','dark');};
  const cross=(y:number,size=.085)=>{b(size,.006,size*.29,0,y,0,pale);b(size*.29,.007,size,0,y+.001,0,pale);};
  const fins=(n:number,r:number,m=metal)=>{c(r*.37,.06,0,.03,0,ink,24);for(let i=0;i<n;i++){const a=i*Math.PI*2/n;const blade=b(r*.66,.037,r*.31,Math.cos(a)*r*.62,.024,Math.sin(a)*r*.62,m);blade.rotation.y=-a+.45;const edge=b(r*.50,.007,r*.055,Math.cos(a)*r*.63,.047,Math.sin(a)*r*.63,metal,.002);edge.rotation.y=-a+.45;}c(r*.23,.025,0,.065,0,brass,24);ring(r*.18,0,.079,0,metal);};
  if(isPack(id)){pack(root,id);return root;}
  if(isShield(id)||isHead(id)||id==='shield-cell'){
    const g=makeGearModel(id);root.add(g);if(isShield(id)||id==='shield-cell')g.rotation.x=-Math.PI/2;return root;
  }
  if(id==='pistol'){
    const model=new THREE.Group(), p=makePistol(model);p.right.root.removeFromParent();p.left.root.removeFromParent();p.flash.removeFromParent();styleCharacter(model);model.rotation.z=Math.PI/2;root.add(model);return root;
  }
  if(id==='knife'){
    const k=makeKnife(root);k.right.wrist.parent?.removeFromParent();styleCharacter(root);return root;
  }
  switch(id){
    case 'pistol-ammo': {const cart=paint(0xc98749,'cardboard');b(.24,.073,.15,0,.0365,0,cart,.009);b(.243,.014,.153,0,.068,0,paint(0x9b603e,'cardboard'),.003);itemDecal(root,id,.205,.12,0,.077,0,'top','dark');for(const x of [-.084,.084])b(.026,.009,.146,x,.076,0,pale,.002);break;}
    case 'medkit': {const fabric=paint(0xd9655f,'fabric'),trim=paint(0x7e3e4d,'fabric');b(.31,.14,.22,0,.07,0,fabric,.035);b(.296,.032,.208,0,.107,0,trim,.012);b(.285,.024,.199,0,.143,0,fabric,.014);cross(.159,.095);for(const x of [-.12,.12]){b(.025,.018,.21,x,.145,0,ink);b(.034,.022,.041,x,.086,.113,metal,.006);}b(.12,.030,.031,0,.164,-.085,ink);for(const x of [-.05,.05])b(.025,.045,.025,x,.145,-.085,ink,.008);itemDecal(root,id,.13,.045,0,.066,.114,'front');break;}
    case 'healing-injector': bar(.035,.18,0,.04,0,glass);for(const x of [-.071,.064])bar(.039,.017,x,.042,0,metal);bar(.042,.045,.098,.043,0,ink);bar(.022,.075,-.11,.034,0,metal);b(.09,.012,.030,0,.077,0,pale);itemDecal(root,id,.078,.026,0,.084,0,'top','dark');break;
    case 'service-card': b(.16,.009,.10,0,.0045,0,paint(0x89cfeb));itemDecal(root,id,.147,.086,0,.010,0,'top');label(.14,.014,.011,0,-.035,ink);label(.025,.027,.012,-.047,.012,brass);for(const x of [-.052,-.043,-.034])label(.002,.023,.014,x,.012,ink);break;
    case 'salvage': b(.19,.13,.26,0,.065,0,metal);for(const x of [-.08,0,.08]){b(.025,.14,.27,x,.07,0,ink);b(.013,.014,.247,x,.146,0,metal,.003);}for(const z of [-.085,.085])b(.22,.12,.024,0,.06,z,brass);itemDecal(root,id,.092,.041,0,.14,.041,'top','dark');break;
    case 'research-sample': vial(.063,.23,paint(0x9359ce));break;
    case 'coil': bar(.062,.22,0,.065,0,paint(0x9e543a,'metal'));for(let i=0;i<13;i++)bar(.067,.009,-.095+i*.0158,.069,0,brass);for(const x of [-.12,.12]){bar(.084,.018,x,.084,0,metal);bar(.068,.009,x*1.11,.084,0,ink);}b(.065,.014,.045,0,.137,0,dark);itemDecal(root,id,.052,.031,0,.145,0,'top','dark');break;
    case 'seals': {const tray=paint(0x566b71,'panel');b(.26,.015,.21,0,.0075,0,tray,.006);for(const [x,z,r] of [[-.065,-.030,.051],[.064,.023,.045],[-.045,.061,.031]]){ring(r,x,.022+r*.19,z,paint(0x729b93,'rubber'));ring(r*.75,x,.022+r*.19,z,ink);}itemDecal(root,id,.060,.028,.066,.017,-.069,'top');break;}
    case 'valve': bar(.035,.25,0,.055,0,metal);for(const x of [-.073,.06]){bar(.06,.029,x,.062,0,brass);bar(.065,.012,x,.062,0,ink);}bar(.042,.035,.126,.049,0,metal);for(const x of [-.026,.012,.034])bar(.037,.008,x,.055,0,ink);break;
    case 'turbine': ring(.16,0,.031,0,ink);fins(8,.15);break;
    case 'terminal': b(.22,.062,.11,0,.031,0,paint(0x49b4ab));for(const x of [-.075,0,.075]){c(.024,.012,x,.068,0,brass,12);b(.028,.003,.005,x,.076,0,ink,0);b(.042,.027,.04,x,.031,.061,ink);b(.034,.012,.012,x,.035,.083,metal,.002);}for(const x of [-.107,.107])b(.009,.08,.115,x,.04,0,metal);break;
    case 'board': b(.23,.013,.15,0,.007,0,paint(0x3d9b88));b(.075,.025,.08,.015,.027,0,ink);for(let i=0;i<7;i++){label(.009,.038,.016,-.084+i*.027,.067,brass);label(.003,.038,.020,-.084+i*.027,-.043,brass);}for(const x of [-.076,.076])for(const z of [-.042,.039]){b(.024,.025,.025,x,.024,z,metal,.002);label(.018,.012,.040,x,z,dark);}screws(.18,.1,.017);itemDecal(root,id,.063,.034,.015,.041,0,'top','dark');break;
    case 'servo': b(.24,.14,.19,0,.07,0,paint(0x9677bd));for(const x of [-.10,.10])for(const y of [.032,.072,.112])b(.018,.017,.18,x,y,0,metal,.003);c(.074,.038,0,.155,0,metal,24);c(.040,.045,0,.186,0,ink,20);c(.019,.025,0,.22,0,brass,12);itemDecal(root,id,.12,.063,0,.081,.097,'front','dark');break;
    case 'core': device(.19,.17,.064,paint(0x9677bd));b(.083,.025,.065,0,.11,0,red);for(const x of [-.075,.075])for(const z of [-.05,0,.05])b(.034,.013,.018,x,.027,z,brass);break;
    case 'sealbag': packet(.15,.21,.06,paint(0xa6b8a2));b(.034,.014,.047,.05,.075,-.056,red);break;
    case 'manual': booklet(.20,.25,.038,paint(0x44848b));label(.09,.044,.053,0,-.027,brass);break;
    case 'lens': c(.119,.045,0,.023,0,brass,28);ring(.10,0,.050,0,metal);ring(.087,0,.06,0,ink);ball(.076,.025,.076,0,.055,0,paint(0x5697b5));for(let i=0;i<12;i++){let a=i*Math.PI/6;const tab=b(.009,.026,.018,Math.sin(a)*.115,.028,Math.cos(a)*.115,metal,.003);tab.rotation.y=a;}ball(.032,.006,.018,-.024,.080,-.029,paint(0xb3e2e2));break;
    case 'recorder': {
      device(.31,.21,.072,brass);
      screen(.092,.14,.113,-.074,-.006);
      b(.115,.039,.171,.082,.118,0,ink,.016);
      for(let i=0;i<9;i++)b(.077,.006,.008,.082,.142,-.060+i*.015,metal,.001);
      for(const x of [-.111,-.047])c(.018,.012,x,.109,.084,x<-.09?red:glass,12);
      b(.053,.029,.039,.104,.056,.119,metal,.006);
      break;
    }
    case 'tray': b(.28,.018,.18,0,.009,0,metal);for(const x of [-.13,.13])b(.02,.045,.18,x,.04,0,metal);for(const z of [-.083,.083])b(.25,.045,.02,0,.04,z,metal);for(const x of [-.082,0,.082])b(.06,.007,.13,x,.020,0,paint(0x6b9ea2),.003);itemDecal(root,id,.054,.026,0,.027,.039,'top');break;
    case 'calibration': {
      device(.24,.21,.092,metal);
      b(.175,.028,.123,0,.14,.009,ink,.011);
      for(const x of [-.077,.077]){
        b(.025,.065,.118,x,.178,.009,metal,.006);
        b(.017,.023,.094,x*.86,.17,.009,brass,.003);
      }
      b(.105,.047,.057,0,.176,.009,tint,.007);
      screen(.083,.041,.124,0,-.07);
      for(const x of [-.054,.054])c(.017,.018,x,.111,.077,x<0?glass:red,12);
      break;
    }
    case 'spectrum': device(.27,.21,.13,ink);for(const [i,col] of [glass,paint(0x9677bd),red].entries()){b(.038,.016,.12,-.072+i*.072,.151,0,col);b(.022,.004,.09,-.072+i*.072,.161,0,pale,.002);}itemDecal(root,id,.14,.034,0,.15,-.074,'top','dark');break;
    case 'archive': b(.22,.04,.24,0,.02,0,paint(0x9677bd));c(.086,.012,0,.048,0,metal,28);ring(.075,0,.056,0,ink);c(.033,.015,0,.055,0,ink);for(let i=0;i<5;i++)ring(.041+i*.006,0,.057,0,brass);itemDecal(root,id,.09,.025,-.031,.051,.099,'top','dark');break;
    case 'pump': b(.31,.10,.27,0,.05,0,paint(0x49b4ab));ring(.11,0,.075,0,metal);c(.06,.08,0,.08,0,ink,24);ring(.049,0,.126,0,metal);bar(.066,.10,.17,.068,0,metal);for(const x of [-.115,.10])for(const z of [-.094,.094])c(.016,.018,x,.108,z,brass,8);itemDecal(root,id,.08,.040,-.117,.105,0,'top','dark');break;
    case 'rail': b(.67,.045,.14,0,.023,0,metal);for(const z of [-.047,.047]){b(.65,.047,.022,0,.066,z,ink);b(.65,.008,.018,0,.092,z,metal,.002);}for(const x of [-.27,0,.27]){b(.035,.014,.13,x,.008,0,brass);for(const z of [-.046,.046])c(.012,.006,x,.095,z,brass,8);}itemDecal(root,id,.13,.036,-.16,.047,0,'top','dark');break;
    case 'wrench': b(.32,.032,.048,-.03,.016,0,metal);for(const s of [-1,1]){const jaw=b(.095,.036,.035,.16,.018,s*.043,metal);jaw.rotation.y=s*.46;}b(.16,.014,.034,-.10,.037,0,paint(0xd5a15c,'rubber'));for(let i=0;i<8;i++)b(.006,.006,.030,-.17+i*.019,.045,0,ink,0);ring(.028,-.184,.018,0,metal);break;
    case 'gauge': c(.10,.065,0,.035,0,ink,28);c(.089,.014,0,.069,0,metal,28);c(.078,.009,0,.079,0,pale,28);for(let i=0;i<11;i++){const a=(i/10)*Math.PI*1.5+Math.PI*.25;const mark=b(.005,.003,.013,Math.cos(a)*.063,.085,Math.sin(a)*.063,ink,0);mark.rotation.y=Math.PI/2-a;}line(-.027,.028,.044,-.032,.088,.009,red);c(.010,.007,0,.092,0,ink,12);b(.044,.055,.055,0,.028,.12,brass);break;
    case 'mounting-clamp': ring(.084,0,.022,0,tint);ring(.069,0,.022,0,ink);for(const x of [-.086,.086]){b(.048,.03,.08,x,.016,.02,metal);c(.017,.012,x,.037,.04,ink,8);c(.009,.006,x,.045,.04,brass,6);}break;
    case 'bearing-set': for(const x of [-.073,.073]){ring(.067,x,.019,0,tint);ring(.039,x,.02,0,metal);ring(.058,x,.033,0,metal);for(let i=0;i<9;i++)ball(.010,.010,.010,x+Math.cos(i*Math.PI*2/9)*.05,.035,Math.sin(i*Math.PI*2/9)*.05,ink);}break;
    case 'ceramic-impeller': fins(5,.134,tint);break;
    case 'hydraulic-module': device(.24,.18,.12,tint);for(const x of [-.074,.074])for(const z of [-.042,.042])c(.027,.025,x,.16,z,metal);break;
    case 'alloy-spindle': bar(.037,.34,0,.044,0,tint);for(const x of [-.10,.06,.13]){bar(.057,.041,x,.059,0,metal);bar(.059,.009,x-.022,.059,0,ink);}for(const x of [-.17,-.155,.155,.17])bar(.041,.006,x,.045,0,brass);break;
    case 'phase-coupler': for(const x of [-.073,.073]){bar(.062,.082,x,.067,0,tint);for(const z of [-.056,.056])b(.053,.061,.021,x,.063,z,ink);bar(.067,.013,x*1.55,.067,0,metal);for(const dz of [-.032,.032])b(.033,.009,.012,x,.132,dz,brass);}bar(.035,.065,0,.067,0,brass);break;
    case 'fuse-strip': b(.23,.026,.11,0,.013,0,ink);for(let i=0;i<4;i++){const x=-.075+i*.05;b(.041,.052,.073,x,.039,0,tint);b(.027,.009,.038,x,.067,0,glass,.003);for(const z of [-.035,.035])b(.035,.012,.018,x,.033,z,brass);b(.027,.006,.008,x,.068,-.026,pale,.001);}break;
    case 'signal-relay': b(.095,.12,.10,0,.06,0,tint);b(.105,.028,.11,0,.015,0,ink);b(.068,.044,.005,0,.073,.052,ink);itemDecal(root,id,.061,.039,0,.073,.056,'front','screen');for(const x of [-.026,0,.026])b(.012,.025,.018,x,.012,.062,brass);b(.074,.012,.076,0,.124,0,metal);break;
    case 'fiber-module': device(.22,.10,.045,tint);for(const z of [-.022,.022])b(.06,.036,.035,-.12,.027,z,metal);label(.06,.05,.075,.036,0,ink);break;
    case 'pulse-logger': {
      device(.14,.25,.071,tint);
      screen(.103,.125,.111,0,-.032);
      for(const x of [-.036,0,.036])b(.020,.013,.022,x,.110,.068,x===0?red:metal,.004);
      for(const x of [-.071,.071]) b(.025,.073,.260,x,.042,0,ink,.010);
      for(const x of [-.046,.046]) {
        const plug=c(.014,.039,x,.039,.139,metal,12);plug.rotation.x=Math.PI/2;
      }
      break;
    }
    case 'field-processor': b(.23,.043,.17,0,.022,0,tint);b(.12,.017,.10,0,.053,0,ink);for(let i=0;i<8;i++)b(.012,.013,.031,-.091+i*.026,.019,.094,brass);for(let i=0;i<6;i++)b(.011,.015,.096,-.047+i*.019,.067,0,metal,.002);screws(.18,.13,.047);break;
    case 'cargo-straps': {const web=paint('art' in spec?spec.art:spec.color,'fabric');for(const r of [.084,.070,.056])ring(r,0,.019,0,web);b(.13,.022,.047,.076,.021,.05,web);b(.041,.029,.064,.125,.025,.05,metal);b(.022,.003,.038,.125,.042,.05,ink,0);for(let i=0;i<5;i++)b(.006,.004,.042,.024+i*.014,.034,.05,pale,0);break;}
    case 'desiccant-kit': packet(.13,.18,.05);break;
    case 'cargo-transponder': device(.20,.13,.055,tint);b(.034,.026,.075,-.114,.035,0,ink);screen(.091,.042,.090);break;
    case 'reefer-controller': {
      device(.26,.18,.11,tint);
      screen(.144,.056,.151,-.012,-.030);
      for(const x of [-.093,.093]) {
        b(.046,.064,.044,x,.043,.101,ink,.006);
        b(.035,.021,.019,x,.052,.128,metal,.004);
      }
      for(let i=0;i<5;i++)b(.11,.007,.008,-.030,.144,.015+i*.012,metal,.001);
      c(.027,.024,.082,.142,.042,brass,16);
      break;
    }
    case 'sealed-waybill': booklet(.23,.15,.028,tint);b(.031,.039,.151,.057,.019,0,ink);label(.038,.038,.043,.057,0,red);break;
    case 'field-swabs': packet(.20,.10,.024,tint);for(const z of [-.025,.025]){b(.15,.009,.009,0,.033,z,pale);ball(.016,.009,.013,-.066,.039,z,metal);}break;
    case 'optical-standard': b(.13,.022,.13,0,.011,0,ink);c(.048,.012,0,.028,0,tint,24);ring(.036,0,.038,0,metal);c(.026,.006,0,.040,0,glass,24);screws(.10,.10,.025);break;
    case 'salt-crystals': {const base=paint(0x4c788e);b(.19,.015,.18,0,.008,0,base,.005);for(const [i,[x,z,r,h]] of [[-.045,.02,.045,.12],[.04,.03,.034,.075],[.018,-.044,.045,.15]].entries()){const crystal=new THREE.CylinderGeometry(r*.42,r,h,5);mesh(root,crystal,i===1?paint(0xc5e3ea):tint,x,.02+h/2,z);const tip=new THREE.ConeGeometry(r*.43,h*.35,5);mesh(root,tip,paint(0xd3e8f0),x,.02+h*1.15,z);}break;}
    case 'inert-substrate': for(let i=0;i<3;i++){b(.22,.014,.12,(i-1)*.012,.008+i*.019,0,i===1?metal:tint);for(const z of [-.051,.051])b(.19,.005,.009,(i-1)*.012,.017+i*.019,z,ink,0);}itemDecal(root,id,.09,.039,.026,.058,0,'top');break;
    case 'brine-reference': vial(.055,.18,tint);break;
    case 'spectral-master': b(.17,.032,.19,0,.016,0,ink);ring(.070,0,.037,0,tint);c(.041,.01,0,.042,0,glass,24);ring(.028,0,.052,0,brass);for(const x of [-.07,.07]){b(.022,.022,.16,x,.033,0,metal);for(let j=0;j<4;j++)b(.008,.006,.011,x,.049,-.055+j*.036,pale,0);}break;
    case 'gauze-roll': {const cloth=paint(0xd5ded1,'fabric');bar(.047,.12,0,.048,0,cloth);for(const x of [-.062,.062]){bar(.037,.008,x,.048,0,paper);bar(.020,.009,x,.048,0,ink);}for(let i=0;i<5;i++)bar(.048,.007,-.045+i*.022,.048,0,pale);b(.085,.014,.066,.018,.008,.058,cloth);for(let i=0;i<5;i++)b(.077,.003,.005,.018,.017,.035+i*.010,pale,0);break;}
    case 'saline-pouch': b(.14,.058,.22,0,.029,0,tint,.026);for(const x of [-.062,.062])b(.008,.012,.18,x,.036,0,pale,.003);itemDecal(root,id,.090,.075,0,.059,.02,'top');b(.025,.023,.039,0,.015,.125,metal);b(.040,.025,.022,0,.017,.151,ink);break;
    case 'trauma-dressing': packet(.21,.13,.045);cross(.056,.065);break;
    case 'diagnostic-cartridge': b(.23,.051,.10,0,.026,0,tint);b(.10,.077,.078,.062,.039,0,ink);itemDecal(root,id,.064,.040,.062,.079,0,'top','screen');b(.05,.026,.064,-.13,.022,0,metal);for(const z of [-.03,.03])b(.17,.004,.006,-.04,.055,z,metal,0);break;
    case 'surgical-optics': for(const x of [-.062,.062]){bar(.05,.12,x,.058,0,tint).rotation.set(Math.PI/2,0,0);c(.042,.017,x,.108,0,metal,24);c(.033,.015,x,.119,0,glass,24);ring(.027,x,.129,0,ink);}b(.056,.04,.047,0,.074,0,metal);break;
    case 'clinic-memory': device(.18,.14,.049,tint);screen(.105,.068,.088);for(let i=0;i<5;i++)b(.013,.009,.028,-.055+.027*i,.025,.079,brass);break;
    case 'meal-tin': c(.072,.10,0,.05,0,tint,24);c(.075,.012,0,.107,0,metal,24);c(.075,.009,0,.006,0,metal,24);ring(.057,0,.112,0,metal);ring(.025,.006,.121,.016,metal);itemDecal(root,id,.087,.059,0,.058,.073,'front');break;
    case 'tea-packet': packet(.12,.17,.034,tint);label(.049,.05,.042,0,0,paint(0x628d63));break;
    case 'ration-brick': packet(.12,.21,.08,tint);b(.024,.085,.21,-.038,.041,0,brass);break;
    case 'brewer-cartridge': bar(.052,.21,0,.056,0,tint);for(const x of [-.073,0,.073])bar(.057,.016,x,.059,0,metal);for(const x of [-.105,.105])bar(.044,.012,x,.055,0,ink);b(.075,.005,.035,0,.113,0,pale,.002);itemDecal(root,id,.065,.029,0,.116,0,'top','dark');break;
    case 'provision-crate': b(.23,.14,.21,0,.07,0,paint(0xd08e7c,'cardboard'));b(.232,.022,.212,0,.137,0,tint,.01);b(.042,.147,.22,0,.074,0,brass);b(.24,.148,.037,0,.074,0,brass);itemDecal(root,id,.090,.045,.063,.156,-.057,'top');for(const s of [-1,1])b(.024,.044,.036,s*.025,.161,0,brass,.008);break;
    case 'travel-towel': for(let i=0;i<3;i++){b(.17,.032,.13,i*.008,.016+i*.031,0,tint,.015);for(let j=0;j<3;j++)b(.15,.002,.005,i*.008,.034+i*.031,-.038+j*.012,pale,0);}b(.16,.006,.018,.015,.098,.038,pale);break;
    case 'sewing-roll': bar(.046,.19,0,.05,0,tint);for(const x of [-.063,.063]){bar(.05,.024,x,.05,0,ink);b(.027,.011,.043,x,.103,0,metal,.004);}b(.07,.025,.047,0,.098,0,metal);itemDecal(root,id,.052,.028,0,.112,0,'top');break;
    case 'pocket-radio': b(.12,.14,.065,0,.07,0,tint);b(.114,.013,.066,0,.137,0,metal,.005);b(.038,.025,.005,-.027,.11,.034,ink);itemDecal(root,id,.031,.018,-.027,.11,.038,'front','screen');for(let i=0;i<7;i++)b(.066,.004,.006,0,.027+i*.011,.035,ink);c(.008,.09,-.044,.182,0,metal);c(.012,.015,.042,.151,0,ink,16);break;
    case 'film-camera': b(.20,.11,.080,0,.055,0,tint);b(.195,.074,.083,0,.054,0,paint(0x52666b,'rubber'));b(.073,.027,.07,0,.122,0,metal);const cameraLens=c(.056,.061,0,.06,.065,ink,24);cameraLens.rotation.x=Math.PI/2;const bezel=c(.048,.020,0,.06,.101,metal,24);bezel.rotation.x=Math.PI/2;const cameraGlass=c(.038,.015,0,.06,.114,glass,24);cameraGlass.rotation.x=Math.PI/2;b(.05,.027,.008,.064,.102,.045,metal,.003);b(.031,.018,.006,.064,.102,.052,glass,.002);c(.022,.013,-.067,.119,0,ink);break;
    case 'crew-chronometer': c(.067,.032,0,.016,0,tint,28);ring(.061,0,.038,0,brass);c(.052,.007,0,.036,0,pale,28);for(let j=0;j<12;j++){const a=j*Math.PI/6;const dot=b(.004,.003,.008,Math.sin(a)*.046,.044,Math.cos(a)*.046,ink,0);dot.rotation.y=a;}line(0,0,.024,-.02,.049,.005,ink);line(0,0,-.012,-.036,.050,.003,red);ring(.017,0,.023,-.082,brass);break;
    case 'luggage-brooch': c(.066,.014,0,.008,0,tint,6);ring(.047,0,.019,0,brass);b(.075,.005,.014,0,.022,.014,brass);b(.034,.005,.036,0,.023,-.009,brass);for(const x of [-.032,.032])ball(.009,.006,.009,x,.022,-.025,pale);break;
    case 'tally-slip': b(.16,.005,.10,0,.003,0,paper);itemDecal(root,id,.148,.086,0,.006,0,'top');b(.034,.004,.023,.055,.006,.035,red,.001);break;
    case 'crew-register': booklet(.17,.23,.026);for(const z of [-.07,0,.07])b(.027,.043,.019,-.079,.021,z,ink);label(.09,.065,.04);break;
    case 'survey-plates': booklet(.24,.16,.025);label(.18,.116,.040,0,0,glass);line(-.075,.033,.073,-.026,.043,.005,pale);break;
    case 'insurance-ledger': booklet(.22,.24,.06);b(.026,.067,.242,-.065,.035,0,ink);label(.09,.075,.075,0,0,brass);break;
    case 'first-voyage-log': for(const s of [-1,1]){const page=b(.12,.026,.19,s*.06,.015,0,paper);page.rotation.z=s*.07;for(let i=0;i<6;i++)label(.078,.003,.039,s*.063,-.061+i*.022,ink);}b(.023,.03,.2,0,.015,0,tint);b(.013,.006,.205,-.013,.034,0,brass,0);break;
    case 'sealed-port-deed': b(.21,.019,.13,0,.0095,0,paper);for(const x of [-.105,.105]){bar(.018,.14,x,.022,0,tint).rotation.set(Math.PI/2,0,0);b(.024,.008,.026,x,.042,0,brass,.002);}itemDecal(root,id,.125,.066,0,.020,-.014,'top');c(.026,.012,0,.032,.045,red,24);ring(.013,0,.040,.045,brass);break;
    case 'navigation-divider': {
      for(const side of [-1,1]){
        line(0,-.080,.069*side,.071,.019,.018,brass);
        line(.048*side,.027,.079*side,.096,.017,.011,metal);
        for(let i=0;i<5;i++)
          b(.008,.004,.004,side*(.017+i*.006),.032,-.049+i*.012,ink,.001);
      }
      c(.031,.026,0,.025,-.080,tint,20);
      c(.016,.012,0,.043,-.080,metal,18);
      b(.006,.004,.026,0,.051,-.080,ink,.001);
      b(.036,.019,.035,0,.021,-.108,metal,.006);
      break;
    }
    case 'deck-compass': b(.14,.057,.14,0,.029,0,tint);ring(.058,0,.060,0,metal);c(.052,.012,0,.064,0,ink,24);for(let i=0;i<8;i++){const a=i*Math.PI/4;const dot=b(.005,.003,.010,Math.cos(a)*.043,.074,Math.sin(a)*.043,pale,0);dot.rotation.y=Math.PI/2-a;}line(-.03,.03,.03,-.03,.077,.014,pale);line(0,0,.033,-.033,.080,.012,red);break;
    case 'tide-sensor': bar(.031,.26,0,.038,0,tint);bar(.045,.09,-.074,.046,0,ink);for(const x of [.025,.055,.095,.12])bar(.035,.012,x,.038,0,metal);b(.070,.009,.028,-.075,.092,0,metal,.003);itemDecal(root,id,.060,.024,-.075,.098,0,'top','dark');break;
    case 'gyro-sight': b(.18,.045,.17,0,.023,0,tint);const gyro=ring(.074,0,.12,0,metal);gyro.rotation.x=0;const ring2=ring(.060,0,.12,0,brass);ring2.rotation.set(0,Math.PI/2,0);ball(.050,.05,.05,0,.12,0,glass);for(const x of [-.063,.063])b(.025,.12,.045,x,.083,0,ink);itemDecal(root,id,.085,.030,0,.048,.05,'top');break;
    case 'beacon-oscillator': device(.24,.15,.075,tint);c(.019,.05,.075,.13,-.045,metal);screen(.10,.049,.113,-.035);break;
    case 'navigator-keepsake': b(.19,.042,.14,0,.021,0,tint);const compass=ring(.069,0,.12,0,brass);compass.rotation.x=0;ball(.051,.051,.028,0,.12,0,glass);for(const x of [-.023,.023])b(.010,.012,.005,x,.12,.028,pale,.002);b(.03,.08,.028,0,.079,0,metal);itemDecal(root,id,.090,.032,0,.046,.045,'top');break;
    case 'cleaning-kit': b(.17,.066,.12,0,.033,0,tint);b(.165,.018,.115,0,.062,0,ink,.006);b(.125,.016,.014,0,.078,-.049,ink);for(const x of [-.045,.045]){b(.023,.015,.12,x,.076,0,metal);b(.027,.024,.025,x,.069,.067,brass,.005);}itemDecal(root,id,.071,.047,0,.076,0,'top');break;
    case 'range-earplugs': b(.135,.035,.09,0,.018,0,ink,.016);b(.122,.008,.077,0,.039,0,tint,.008);for(const x of [-.037,.037]){c(.022,.028,x,.054,0,tint);c(.013,.016,x,.076,0,metal);ring(.018,x,.077,0,ink);}break;
    case 'rangefinder-sleeve': bar(.046,.23,0,.049,0,paint(0x7f9dc2,'fabric'));for(const x of [-.080,.079]){bar(.052,.025,x,.053,0,ink);b(.019,.007,.057,x,.109,0,metal,.002);}b(.10,.018,.02,0,.099,0,metal);itemDecal(root,id,.071,.027,0,.110,0,'top','dark');break;
    case 'range-calibrator': device(.22,.18,.09,tint);screen(.11,.069,.13,-.039);c(.034,.045,.067,.132,.018,ink);c(.017,.008,.067,.16,.018,glass);break;
    default: { const exhaustive:never=id; throw new Error(`Missing loot model: ${exhaustive}`); }
  }
  return root;
}

// Centre the footprint and ground every pose; geometry/materials remain shared between instances.
export function makeLootModel(id:ItemId):THREE.Group {
  let model=prototypes.get(id);
  if(!model){
    const content=build(id);content.updateMatrixWorld(true);
    content.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=!o.name.startsWith('printed-');o.receiveShadow=true;}});
    // Cache the rigid, UV-rescaled loot details once. Gear/viewmodel parts already
    // use their own rigid batching and retain the shared authored transforms.
    if(!isShield(id)&&!isHead(id)&&id!=='shield-cell'&&id!=='pistol'&&id!=='knife')mergeRigidDetails(content,[],1,true);
    const bounds=new THREE.Box3().setFromObject(content),center=bounds.getCenter(new THREE.Vector3());
    content.position.set(-center.x,-bounds.min.y,-center.z);
    model=new THREE.Group();model.name='loot-model-'+id;model.add(content);
    prototypes.set(id,model);
  }
  return model.clone(true);
}
