import * as THREE from 'three';
import {box,cylinder,mesh,strut} from './detail/geometry.ts';
import {enamel,emissive,finish,type Materials} from './detail/materialLibrary.ts';
import {contactShade} from './detail/contactShade.ts';
import {makeStorageCabinet} from './detail/caseModels.ts';
import {fixtureCase,type FixtureCase} from './caseFixtures.ts';
import {dispatchOffice,dispatchUpperY,eastCabins,gangways,shipDeck,shipLevels,shipOutline,sunDeck,westGuestCabins} from './harborPlan.ts';
import type {Solid,Slope} from './worldQueries.ts';

// Fictional civil passenger terminal and ship. The same dimensions drive
// visible structure, support, walkable stairs and interior collision.
export function buildHarbor(root:THREE.Group,m:Materials,solids:Solid[],searchable:FixtureCase[]){
  const group=new THREE.Group();group.name='harbor-3.5B';root.add(group);
  const white=finish(0xd8e8df,'plaster'),navy=finish(0x244858,'metal'),teal=finish(0x4d9c9c,'metal');
  const blue=finish(0x537892,'fabric'),glass=enamel(0x7bc8cf),wood=finish(0xb9916c,'wood');
  const carpet=finish(0x567b78,'carpet'),coral=finish(0xb76858,'fabric'),linen=finish(0xf3eadb,'fabric');
  const deck=finish(0xb9a78b,'deck'),safety=enamel(0xeabe72),light=emissive(0xe5f9e2,.7),readingLight=emissive(0xffe0a5,.48);
  const ceiling=finish(0xdfe1d3,'ceiling');
  const oak=finish(0x806049,'wood'), brass=finish(0xc9a376,'metal');
  const upholstery=finish(0x2d716e,'fabric'), aisle=finish(0x395765,'carpet');
  const serviceTile=finish(0x8caca7,'tile'), stone=finish(0xc4b8a5,'tile');
  const parquet=finish(0xa58264,'wood',.84);
  const blueDeck=finish(0x688787,'deck'), enamelCabinet=finish(0xb8cec4,'panel');
  const blackGlass=finish(0x2b475c,'panel'), screen=emissive(0x527c8c,.28);
  const leafMat=finish(0x52816a,'paint'), leafYoung=finish(0x7ea37b,'paint'), soil=finish(0x504139,'concrete');
  const leafGeo=new THREE.SphereGeometry(1,7,4);
  const windowGlass=new THREE.MeshStandardMaterial({
    color:0xa7dfdc, transparent:true, opacity:.21, depthWrite:false, roughness:.23, side:THREE.DoubleSide,
  });
  const cabinPanels=[finish(0x739d96,'panel'),finish(0x678e89,'panel'),finish(0xb58f77,'panel')];
  const cabinFloors=[finish(0x718d85,'carpet'),finish(0x657f89,'carpet'),finish(0x9b8688,'carpet')];
  const railPosts=new Set<string>();
  const b=(x:number,y:number,z:number,w:number,h:number,d:number,mat:THREE.Material,bevel=0)=>box(group,mat,w,h,d,x,y,z,bevel);
  function solid(x:number,y:number,z:number,w:number,h:number,d:number,mat:THREE.Material,bevel=0){const o=b(x,y,z,w,h,d,mat,bevel);o.castShadow=true;solids.push({min:[x-w/2,y-h/2,z-d/2],max:[x+w/2,y+h/2,z+d/2]});return o;}
  function slab(x1:number,x2:number,z1:number,z2:number,y:number,mat=wood){const thickness=.19;const o=b((x1+x2)/2,y-thickness/2,(z1+z2)/2,x2-x1,thickness,z2-z1,mat);o.castShadow=true;solids.push({min:[x1,y-thickness,z1],max:[x2,y,z2],floor:true,walkSurface:true,surface:'metal'});}
  function incline(x1:number,x2:number,z1:number,z2:number,axis:0|2,start:number,height:number,gradient:number,mat=teal){
    const slope:Slope={axis,start,height,gradient};const g=new THREE.BoxGeometry(x2-x1,.16,z2-z1);g.translate((x1+x2)/2,-.08,(z1+z2)/2);const p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+height+((axis===0?p.getX(i):p.getZ(i))-start)*gradient);g.computeVertexNormals();mesh(group,g,mat).castShadow=true;
    solids.push({min:[x1,-.16,z1],max:[x2,0,z2],floor:true,walkSurface:true,surface:'metal',slope});
  }
  const wallX=(x:number,z1:number,z2:number,base:number,h:number,mat=white)=>{if(z2-z1>.01)solid(x,base+h/2,(z1+z2)/2,.18,h,z2-z1,mat);};
  const wallZ=(z:number,x1:number,x2:number,base:number,h:number,mat=white)=>{if(x2-x1>.01)solid((x1+x2)/2,base+h/2,z,x2-x1,h,.18,mat);};
  function windowWall(x:number,a:number,c:number,y:number,h:number,centers:readonly number[],width=2.25) {
    const sill=1.24, head=Math.min(h-.32,2.52);
    let cursor=a;
    for(const z of centers) {
      const start=z-width/2,end=z+width/2;
      wallX(x,cursor,start,y,h);
      wallX(x,start,end,y,sill);
      wallX(x,start,end,y+head,h-head);
      solids.push({min:[x-.045,y+sill,start],max:[x+.045,y+head,end]});
      const pane=mesh(group,new THREE.PlaneGeometry(width,head-sill),windowGlass,x,y+(sill+head)/2,z);
      pane.rotation.y=Math.PI/2;
      for(const level of [sill,head])b(x,y+level,z,.26,.09,width+.13,navy,.018);
      for(const offset of [-width/2,0,width/2])b(x,y+(sill+head)/2,z+offset,.22,head-sill,.07,navy,.012);
      b(x+.047,y+sill+.065,z,.022,.020,width-.16,brass);
      cursor=end;
    }
    wallX(x,cursor,c,y,h);
  }
  function openingX(x:number,z1:number,z2:number,base:number,h:number,doors:readonly number[],width=1.8,mat=white){let cursor=z1;for(const door of doors){wallX(x,cursor,door-width/2,base,h,mat);solid(x,base+2.35+(h-2.35)/2,door,.18,h-2.35,width,mat);for(const dz of [-width/2,width/2])b(x,base+1.15,door+dz,.24,2.3,.11,teal);cursor=door+width/2;}wallX(x,cursor,z2,base,h,mat);}
  function openingZ(z:number,x1:number,x2:number,base:number,h:number,door:number,width=2.6,mat=white){wallZ(z,x1,door-width/2,base,h,mat);wallZ(z,door+width/2,x2,base,h,mat);solid(door,base+2.35+(h-2.35)/2,z,width,h-2.35,.18,mat);for(const dx of [-width/2,width/2])b(door+dx,base+1.15,z,.12,2.3,.24,teal);}
  function rail(x1:number,z1:number,x2:number,z2:number,y:number,vaultAcross?:true) {
    const len=Math.hypot(x2-x1,z2-z1);
    if(len<.01)return;
    const a=new THREE.Vector3(x1,y+1.04,z1), c=new THREE.Vector3(x2,y+1.04,z2);
    strut(group,m.zinc,a,c,.08);
    const drop=new THREE.Vector3(0,-.42,0);
    strut(group,teal,a.clone().add(drop),c.clone().add(drop),.065);
    const n=Math.ceil(len/1.85);
    for(let i=0;i<=n;i++){
      const x=x1+(x2-x1)*i/n, z=z1+(z2-z1)*i/n;
      const key=[x,y,z].map(n=>n.toFixed(4)).join('/');
      if(railPosts.has(key))continue;
      railPosts.add(key);
      b(x,y+.52,z,.075,1.04,.075,m.zinc);
    }
    const x=(x1+x2)/2,z=(z1+z2)/2,hx=Math.max(.09,Math.abs(x2-x1))/2,hz=Math.max(.09,Math.abs(z2-z1))/2;
    solids.push({min:[x-hx,y,z-hz],max:[x+hx,y+1.06,z+hz],vaultAcross});
  }
  function slopedHandrail(x:number,start:number,end:number,y:number,gradient:number) {
    const top=.91;
    const yAt=(z:number)=>y+(z-start)*gradient;
    for(const [offset,width,mat] of [[.87,.08,teal],[.39,.055,m.zinc]] as const)
      strut(group,mat,new THREE.Vector3(x,y+offset,start),new THREE.Vector3(x,yAt(end)+offset,end),width);
    const bays=Math.ceil(Math.abs(end-start)/1.82);
    for(let i=0;i<=bays;i++){
      const z=start+(end-start)*i/bays;
      const floor=yAt(z),key=[x,floor,z].map(n=>n.toFixed(4)).join('/');
      if(railPosts.has(key))continue;
      railPosts.add(key);
      b(x,floor+.435,z,.075,.87,.075,navy,.012);
    }
    solids.push({min:[x-.045,-top,Math.min(start,end)],max:[x+.045,0,Math.max(start,end)],
      slope:{axis:2,start,height:y+top,gradient}});
  }
  function seat(x:number,y:number,z:number,w:number,d:number,facing=1,mat=upholstery,back=true) {
    contactShade(group,x,y+.034,z,w+.32,d+.31);
    solid(x,y+.28,z,w,.49,d,oak,.035);
    const cushions=Math.max(1,Math.round(w/.81));
    const span=w/cushions;
    for(let i=0;i<cushions;i++) {
      const sx=x-w/2+(i+.5)*span;
      b(sx,y+.51,z,span-.025,.14,d-.055,mat,.05);
      if(back)b(sx,y+.80,z-facing*d*.36,span-.032,.53,.15,mat,.055);
    }
    if(back) {
      solid(x,y+.77,z-facing*d*.44,w,.55,.14,oak,.035);
      for(const side of [-1,1])b(x+side*(w/2-.09),y+.64,z,.18,.22,d*.92,oak,.04);
    }
    b(x,y+.11,z+facing*(d/2+.008),w-.22,.056,.032,brass,.01);
  }
  function bench(x:number,y:number,z:number,w=2.0,d=.65,back=true){seat(x,y,z,w,d,1,upholstery,back);}
  function table(x:number,y:number,z:number,w:number,d:number){solid(x,y+.84,z,w,.14,d,wood,.045);for(const dx of [-w*.37,w*.37])for(const dz of [-d*.34,d*.34])solid(x+dx,y+.39,z+dz,.13,.78,.13,navy,.015);}
  function theaterRow(x:number,y:number,z:number){for(let i=-2;i<=2;i++){const zz=z+i*.93;solid(x,y+.29,zz,.77,.58,.82,navy,.05);b(x,y+.62,zz,.73,.16,.79,coral,.055);solid(x+.38,y+.86,zz,.18,.64,.81,coral,.045);b(x,y+.75,zz+.39,.65,.10,.10,navy,.02);}}
  function counter(x:number,y:number,z:number,w=1.8,d=.75){
    contactShade(group,x,y+.034,z,w+.34,d+.32);
    solid(x,y+.48,z,w,.96,d,oak,.035);
    solid(x,y+.981,z,w+.10,.051,d+.09,stone,.023);
    const panels=Math.max(2,Math.round(w/.68));
    for(let i=0;i<panels;i++) {
      const sx=x+(i-(panels-1)/2)*w/panels;
      for(const side of [-1,1])b(sx,y+.49,z+side*(d/2+.004),w/panels-.04,.60,.024,wood,.011);
    }
    for(const side of [-1,1])b(x,y+.81,z+side*(d/2+.019),w-.10,.024,.021,brass,.006);
  }
  function planter(x:number,y:number,z:number,w=1.05,d=.55) {
    solid(x,y+.29,z,w,.58,d,navy,.045);
    b(x,y+.54,z,w+.06,.12,d+.055,brass,.021);
    b(x,y+.580,z,w-.10,.053,d-.08,soil,.027);
    for(const side of [-1,1]) {
      b(x,y+.098,z+side*d*.497,w-.10,.041,.039,m.zinc,.007);
      b(x+side*w*.46,y+.29,z+d*.493,.045,.34,.034,brass,.009);
    }
    for(const dx of [-.28,0,.28]){
      const px=x+dx*w;
      for(let i=0;i<5;i++){
        const angle=i*Math.PI*.4+dx*2.9;
        const base=new THREE.Vector3(px,y+.594,z);
        const tip=new THREE.Vector3(px+Math.cos(angle)*.17,y+.76+(i%3)*.071,z+Math.sin(angle)*.14);
        strut(group,leafMat,base,tip,.011);
        const leaf=mesh(group,leafGeo,i%3===0?leafYoung:leafMat,...tip.toArray());
        leaf.scale.set(.043,.112+(i%3)*.015,.025);
        leaf.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),tip.sub(base).normalize());
      }
    }
  }
  function console(x:number,y:number,z:number) {
    b(x,y+.035,z,.45,.055,.32,navy,.025);
    b(x,y+.25,z-.09,.52,.32,.065,navy,.027);
    b(x,y+.252,z-.052,.44,.24,.012,screen,.006);
    b(x,y+.074,z+.1,.31,.024,.12,blackGlass,.009);
  }
  function stowage(x:number,y:number,z:number,w:number,facing:number,kind:'crates'|'linen'|'supplies') {
    const depth=.84, height=1.92;
    solid(x,y+height/2,z,w,height,depth,navy).visible=false;
    b(x,y+height/2,z-facing*.39,w-.12,1.82,.055,teal);
    for(const side of [-1,1])b(x+side*(w/2-.055),y+height/2,z,.11,height,depth+.04,m.zinc,.015);
    for(const level of [.13,.70,1.27,1.87])b(x,y+level,z,w-.12,.075,depth+.016,navy,.016);
    const count=Math.max(2,Math.floor(w/.58));
    const spacing=(w-.25)/count;
    for(let row=0;row<3;row++)for(let col=0;col<count;col++){
      if((col+row*2)%5===3)continue;
      const px=x+(col-(count-1)/2)*spacing;
      const sy=y+.181+row*.57;
      const bin=kind==='linen'?linen:kind==='supplies'&&(col+row)%3===0?white:col%3===0?wood:col%3===1?teal:blue;
      const h=kind==='linen'?.29:.32+(col%2)*.065;
      b(px,sy+h/2,z+facing*.045,spacing-.08,h,.61,bin,.037);
      b(px,sy+h*.67,z+facing*.357,spacing*.42,.066,.021,kind==='linen'?blue:brass,.009);
    }
  }
  function lockers(x:number,y:number,z:number,bays:number,facing:number) {
    for(let i=0;i<bays;i++){
      const px=x+(i-(bays-1)/2)*.62;
      solid(px,y+.94,z,.62,1.88,.61,navy,.031);
      b(px,y+.964,z+facing*.300,.55,1.715,.045,enamelCabinet,.022);
      for(const level of [1.62,1.67,1.72])b(px,y+level,z+facing*.329,.28,.019,.019,navy,.006);
      b(px+.17,y+1.04,z+facing*.345,.041,.19,.055,brass,.013);
    }
  }
  function cabinFeature(x:number,y:number,z:number,w:number,facing:number,mat:THREE.Material) {
    b(x,y+1.57,z,w,1.75,.09,oak,.044);
    b(x,y+1.60,z+facing*.063,w-.20,1.47,.05,mat,.037);
    for(const side of [-1,1]){
      const px=x+side*(w/2-.24);
      b(px,y+1.61,z+facing*.098,.039,1.22,.028,brass,.007);
    }
    b(x,y+2.17,z+facing*.102,w*.54,.037,.027,readingLight,.006);
  }
  function deckLight(x:number,y:number,z:number) {
    solid(x,y+.29,z,.17,.58,.18,navy,.022);
    b(x,y+.51,z,.21,.106,.22,light,.024);
    b(x,y+.59,z,.25,.065,.25,teal,.016);
  }
  function ceilingBay(x:number,y:number,z:number,w:number,d:number,color=0xffe4bc) {
    b(x,y,z,w,.092,d,ceiling,.038);
    for(const side of [-1,1]) {
      const xx=x+side*(w*.5-.22);
      b(xx,y-.052,z,.17,.063,d-.20,navy,.024);
      b(xx,y-.088,z,.08,.023,d-.33,light,.009);
    }
    for (const side of [-1,1]) {
      const fixture=new THREE.PointLight(color,16,7,2);
      fixture.position.set(x+side*(w*.5-.22),y-.25,z);
      group.add(fixture);
    }
  }
  function bed(x:number,y:number,z:number,mat=carpet,width=1.35) {
    contactShade(group,x,y+.030,z,width+.55,2.53);
    solid(x,y+.235,z,width,.47,2.10,wood,.035);
    solid(x,y+.55,z-1.005,width+.05,1.10,.11,wood,.035);
    b(x,y+.54,z+.025,width-.05,.19,2.0,linen,.055);
    b(x,y+.685,z-.62,width-.23,.15,.44,linen,.055);
    b(x,y+.646,z+.32,width-.015,.072,1.32,mat,.034);
    b(x,y+.49,z+.988,width-.015,.27,.045,mat,.014);
    b(x,y+.680,z-.265,width-.04,.054,.16,linen,.015);
  }
  function nightstand(x:number,y:number,z:number) {
    contactShade(group,x,y+.030,z,.98,.94);
    solid(x,y+.32,z,.70,.64,.68,wood,.028);
    b(x,y+.65,z,.74,.055,.71,wood,.025);
    for(const h of [.28,.48]){
      b(x,y+h,z+.349,.61,.135,.022,wood,.016);
      b(x,y+h,z+.372,.16,.023,.034,m.zinc,.007);
    }
    b(x-.23,y+.701,z-.215,.16,.047,.14,navy,.016);
    cylinder(group,brass,.018,.25,x-.23,y+.837,z-.215,12);
    b(x-.23,y+.965,z-.196,.18,.105,.17,navy,.022);
    b(x-.23,y+.913,z-.196,.135,.018,.125,readingLight,.013);
    const light=new THREE.PointLight(0xffdb9c,6.5,3.2,2);
    light.position.set(x-.23,y+.88,z-.196);
    group.add(light);
  }
  function wardrobe(x:number,y:number,z:number,room:string) {
    searchable.push(fixtureCase('ship-cabin-'+room+'-wardrobe','cabinet','sealbag',
      ['personal','provisions'],[x,y,z],Math.PI/2,'outer','客房衣柜'));
  }
  function lamp(x:number,y:number,z:number,color=0xd8fff0){b(x,y,z,1.15,.07,.17,light,.015);const l=new THREE.PointLight(color,28,8,1.6);l.position.set(x,y-.16,z);group.add(l);}
  function stripes(x:number,y:number,z:number,w:number,d:number){for(let i=0;i<Math.floor(w/.7);i++)b(x-w/2+.35+i*.7,y+.012,z,.24,.013,d,safety);}

  // WEST SHORE. The narrow quay apron is still connected to the legacy 0m land.
  b(-166,.012,-20,11,.026,116,teal);
  const landingHalfDepth=1.9, apronTop=.042;
  // Build the quay strip between the landing pads so the two upper finishes share only an edge.
  for(const [start,end] of [[-78,-48-landingHalfDepth],[-48+landingHalfDepth,-landingHalfDepth],[landingHalfDepth,38]])
    b(-166,apronTop-.007,(start+end)/2,7,.014,end-start,m.concrete);
  for(const z of [-56,-40,-27,-14,12,26,42]){cylinder(group,navy,.22,.68,-170.45,.34,z,14);b(-170.45,.68,z,.62,.10,.42,navy,.03);}
  for(const z of [-48,0]){b(-166,apronTop-.009,z,7.5,.018,landingHalfDepth*2,white);stripes(-166,apronTop,z,6.5,.35);}
  // Rail only along the shoreline between the two actual gateway apertures.
  for(const [a,c] of [[-78,-50],[-46,-2],[2,18],[36,54]])rail(-171.5,a,-171.5,c,0);

  // The hull is modelled with a taper and bow rather than an inaccessible cuboid.
  const {minX:x1,maxX:x2,minZ:z1,maxZ:z2}=shipDeck,base=shipLevels.cabin,upper=shipLevels.upper,H=upper-base-.20;
  const shape=new THREE.Shape();shipOutline.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
  // Tall dark hull with sloped waterline, layered sheer stripes and white bow cap.
  const hull=new THREE.ExtrudeGeometry(shape,{depth:base-shipLevels.sea-.22,bevelEnabled:false});hull.rotateX(-Math.PI/2);hull.translate(0,shipLevels.sea-.06,0);mesh(group,hull,navy).castShadow=true;
  // Visible cap follows the actual hull; the playable support is the inset deck.
  const cap=new THREE.ShapeGeometry(shape);cap.rotateX(-Math.PI/2);cap.translate(0,base-.035,0);mesh(group,cap,white);slab(x1,x2,z1,z2,base,deck);
  for(const x of [-230,-186]){b(x,base-.42,-25.5,.10,.35,135,teal);b(x,base-.09,-25.5,.12,.07,135,white);b(x,base-1.2,-25.5,.12,.23,135,coral);}
  // Two true world-space bridges with physical slopes and railings.
  for(const g of gangways){const slope=(base-0)/(g.minX-g.maxX);incline(g.minX,g.maxX,g.minZ,g.maxZ,0,g.maxX,0,slope,m.zinc);
    for(let i=1;i<Math.floor((g.maxX-g.minX)/.65);i++){const x=g.maxX-i*.65,y=(x-g.maxX)*slope;if(y>.065)b(x,y+.013,g.z,.045,.018,2.9,navy);}
    for(const dz of [-1.53,1.53]){const a=new THREE.Vector3(g.minX,base+1.03,g.z+dz),c=new THREE.Vector3(g.maxX,1.03,g.z+dz);strut(group,teal,a,c,.09);strut(group,m.zinc,a.clone().add(new THREE.Vector3(0,-.48,0)),c.clone().add(new THREE.Vector3(0,-.48,0)),.065);for(let x=g.minX;x<=g.maxX;x+=1.8){const y=(x-g.maxX)*slope;b(x,y+.49,g.z+dz,.075,.98,.075,m.zinc);}solids.push({min:[g.minX,.0,g.z+dz-.045],max:[g.maxX,base+1.05,g.z+dz+.045]});}
  }
  // Cabin outer walls, with uninterrupted east-side walking passage and two openings.
  windowWall(x1,z1,z2,base,H,[-88,-81,-71,-66,-62,-56,-50,-45.6,-39,-34,-29,2,9,14,20,26,34,39]);
  for(const [a,c] of [[z1,-49.5],[-46.5,-1.5],[1.5,z2]]) {
    const centers:number[]=[];
    for(let z=a+3.2;z<c-2;z+=5.2)centers.push(z);
    windowWall(x2,a,c,base,H,centers,2.55);
  }
  for(const z of [-48,0])openingX(x2,z-1.5,z+1.5,base,H,[z],3.0);
  wallZ(z1,x1,x2,base,H);wallZ(z2,x1,x2,base,H);
  for(const [a,c] of [[z1,-49.5],[-46.5,-1.5],[1.5,z2]])b(x2+.09,base+.34,(a+c)/2,.08,.20,c-a,teal);
  b(x1-.09,base+.34,(z1+z2)/2,.08,.20,z2-z1,teal);
  // The promenade has a continuous wainscot beneath its ocean-facing windows.
  b(x1+.105,base+.46,(z1+z2)/2,.045,.88,z2-z1,teal);b(x1+.14,base+.92,(z1+z2)/2,.12,.065,z2-z1,wood);
  for(const [a,c] of [[z1,-50],[-46,-2],[2,z2]]){b(x2-.11,base+.44,(a+c)/2,.04,.84,c-a,teal);b(x2-.15,base+.88,(a+c)/2,.12,.06,c-a,wood);}
  for(const [x,a,c,w] of [[-188.1,-71,39,2.15],[-208.5,-90,40,2.50]]) {
    const z=(a+c)/2;
    b(x,base+.019,z,w,.020,c-a,aisle);
    for(const side of [-1,1])b(x+side*(w/2-.13),base+.031,z,.035,.009,c-a-.25,brass);
    for(let bay=a+3;bay<c-2;bay+=7.2)ceilingBay(x,upper-.29,bay,w+.25,3.5,0xcdf5ed);
  }
  // Physical divider wall faces the long passage. All room entries align to this corridor.
  const partition=-190.7,oldWest=-206;openingX(partition,-69,-14,base,H,[-61,-50,-42,-34,-22],2.05,white);
  openingX(oldWest,-69,-14,base,H,[-61,-22],2.2,white);
  for(const z of [-69,-54,-46,-38,-30,-14])wallZ(z,oldWest,partition,base,H,white);
  // Reception, three distinct cabins, and a shared lounge.
  counter(-202,base,-62,3.5,.82);
  console(-203.25,base+1.01,-62.04);
  // Keep the cross-ship passage straight and group arrival furniture south of it.
  b(-198.4,base+.043,-61.22,14.1,.012,1.96,blueDeck);
  for(const z of [-62.16,-60.28])b(-198.4,base+.051,z,13.98,.010,.040,brass);
  for(const x of [-201.5,-199.15,-196.8]){
    b(x,base+.051,-64.51,.32,.012,.035,brass);
    b(x,base+.051,-64.31,.035,.012,.42,brass);
  }
  seat(-199.4,base,-67.9,4.15,.92,1,upholstery);
  seat(-197,base,-56.3,3.4,.92,-1,blue);
  table(-199.5,base,-65.7,1.65,.79);
  seat(-193.3,base,-65.1,2.4,.81,1,coral);
  table(-193.35,base,-63.8,1.1,.63);
  planter(-195.1,base,-67.85,1.1,.75);
  planter(-204.9,base,-55.1,.65,.69);
  b(-197.85,base+.024,-61.25,10.9,.028,11.2,aisle);
  for(const x of [-201.1,-196.3])ceilingBay(x,upper-.29,-61.4,3.05,7.7);
  b(-198.15,base+1.08,-68.875,13.6,2.01,.06,oak);
  for(const x of [-203,-200.6,-198.2,-195.8,-193.4]) {
    b(x,base+1.77,-68.831,1.8,1.25,.032,navy,.03);
    b(x,base+1.78,-68.803,1.54,1.03,.024,teal,.021);
    b(x,base+1.73,-68.781,1.31,.12,.018,brass,.009);
  }
  for(const x of [-204,-199.2,-194.6]){
    b(x,base+.46,-54.13,3.5,.85,.044,oak);
    b(x,base+.905,-54.155,3.55,.055,.075,brass,.01);
    b(x,base+1.87,-54.136,.10,.54,.091,navy,.026);
    b(x,base+1.88,-54.189,.063,.43,.025,readingLight,.011);
  }
  for(const [i,{z,headWall,nightstand:[nx,nz]}] of eastCabins.entries()){
    b(-198.35,base+.012,z+1,14.7,.020,7.54,cabinFloors[i]);
    b(-198.35,upper-.243,z+1,14.6,.045,7.5,ceiling);
    for(const side of [-1,1]){
      const wall=side===-1?headWall+.117:headWall+7.883;
      b(-198.35,base+.46,wall,14.83,.88,.037,cabinPanels[i]);
      b(-198.35,base+.907,wall+side*-.02,14.80,.052,.064,wood);
    }
    bed(-201.85,base,headWall+1.19,[carpet,blue,coral][i],i===0?1.58:1.35);
    nightstand(nx,base,nz);
    wardrobe(-205.43,base,z+1.75,['a','b','c'][i]);
    cabinFeature(-202.0,base,headWall+.19,4.72,1,[blue,upholstery,coral][i]);
    if(i===0)bench(-196,base,z+2.3,2.0);
    else if(i===1)counter(-196.7,base,z+2.25,2.1,.58);
    else {bed(-197.7,base,headWall+1.19,blue);nightstand(-196.45,base,nz);}
    if(i===1)console(-196.7,base+1.01,z+2.25);
    else {
      seat(-193,base,headWall+6.92,1.32,.69,-1,i===0?blue:coral);
      table(-193.1,base,headWall+5.78,1.08,.57);
    }
    b(-199.8,base+.038,z+.48,3.25,.010,2.41,aisle);
    ceilingBay(-198.8,upper-.31,z+.3,4.5,2.85,0xffe0ad);
  }
  counter(-203,base,-24,2.8,.8);
  seat(-201.5,base,-27.95,3.8,.90,1,coral);
  seat(-198.5,base,-15.05,4.10,.90,-1,upholstery);
  for(const z of [-25.3,-18.55]){
    table(-195.25,base,z,1.32,1.04);
    seat(-195.25,base,z-1.23,1.74,.75,1,upholstery);
    seat(-195.25,base,z+1.23,1.74,.75,-1,upholstery);
  }
  table(-201.5,base,-26.4,1.4,.67);
  planter(-204.9,base,-15.1,1.05,.70);
  b(-198.3,base+.025,-22,13.7,.028,13.6,carpet);
  for(const z of [-29.87,-14.13]){b(-198.2,base+.52,z,15.1,.96,.035,teal);b(-198.2,base+1.01,z,15.1,.06,.11,wood);}
  for(const z of [-25.9,-18.15])ceilingBay(-198,upper-.31,z,9.7,3.45);
  // Medical and luggage service rooms are separated from the landing staircase.
  openingX(-192,-14,3,base,H,[-9,1.5],1.9);
  wallZ(-14,-199.6,-192,base,H);wallZ(-5,-199.6,-192,base,H);wallX(-199.6,-14,3,base,H);
  b(-195.8,base+.018,-9.5,7.32,.024,8.77,serviceTile);
  b(-195.8,base+.018,-1,7.32,.024,7.76,blueDeck);
  counter(-198,base,-9,1.65,.8);
  const examX=-196.1,examZ=-12.05;
  solid(examX,base+.31,examZ,1.12,.60,2.12,m.zinc,.08);
  b(examX,base+.665,examZ,1.06,.20,2.06,upholstery,.075);
  const bolster=b(examX,base+.811,examZ-.70,.99,.155,.62,linen,.045);
  bolster.rotation.x=.20;
  b(examX+.59,base+.45,examZ+.4,.16,.16,.34,navy,.03);
  stowage(-197.85,base,-13.43,2.60,1,'supplies');
  lockers(-197.40,base,-5.62,3,-1);
  b(-195.9,base+1.99,-13.87,2.36,.65,.073,teal,.029);
  for(const x of [-196.6,-195.9,-195.2])b(x,base+2.0,-13.815,.25,.39,.055,white,.017);
  ceilingBay(-195.35,upper-.28,-10,2.65,3.7,0xc5efe6);
  counter(-197.8,base,1.6,2.2,.68);
  stowage(-197.67,base,-4.38,3.37,1,'crates');
  stowage(-195.45,base,-2.35,2.23,1,'linen');
  solid(-193.5,base+.32,-3.44,1.3,.48,.61,navy,.04);
  b(-193.5,base+.51,-3.44,1.25,.071,.60,teal,.021);
  b(-192.91,base+.75,-3.44,.08,.57,.56,m.zinc,.022);
  for(const x of [-194,-193])for(const z of [-3.64,-3.24]){
    const wheel=cylinder(group,navy,.11,.08,x,base+.12,z);
    wheel.rotation.x=Math.PI/2;
  }
  ceilingBay(-195.9,upper-.28,-.85,2.65,3.6,0xcdf3ea);

  // New west accommodation/service wing: genuine rooms, unobstructed central hall
  // and cross passages at both ends of the original east cabins.
  const westRooms=[[-92,-75,-84],[-75,-60,-67],[-60,-44,-51],[-44,-26,-34],[-26,-4,-16],[-4,17,7],[17,32,25],[32,42,37]] as const;
  openingX(-211,z1,z2,base,H,westRooms.map(r=>r[2]),2.4,white);
  for(const [i,[a,c,z]] of westRooms.entries()){
    if(i)wallZ(a,x1,-211,base,H);
    const accent=[navy,wood,carpet,coral,blue,teal,navy,safety][i];
    b(-220,base+.017,(a+c)/2,17.5,.024,c-a-.45,i===4?aisle:i===0||i===5?serviceTile:carpet);
    for(const [lo,hi] of [[a+.15,z-1.2],[z+1.2,c-.15]])if(hi>lo)b(-211-.11,base+.63,(lo+hi)/2,.045,.85,hi-lo,accent);
    if(i===0){
      counter(-225.51,base,z,3.28,1.02);
      b(-226.16,base+1.047,z,.66,.073,.72,m.zinc,.018);
      b(-226.17,base+1.10,z-.21,.55,.033,.13,navy,.016);
    } else if(i===1){
      counter(-225.51,base,z,3.28,.92);
      for (const dz of [-.21,.14]) cylinder(group,white,.15,.048,-226.16,base+1.033,z+dz,18);
    } else if(i===5){
      counter(-225.39,base,z,3.10,.88);
      for(const layer of [0,1,2]) b(-225.91,base+1.06+layer*.076,z,.58,.082,.44,layer===1?blue:linen,.025);
    } else if(i===6){
      counter(-225.51,base,z,3.28,.94);
      cylinder(group,brass,.09,.27,-226.15,base+1.145,z-.12,12);
      for(const dx of [-.12,.13]) cylinder(group,white,.057,.096,-226.10+dx,base+1.057,z+.22,12);
    } else if(i===7){
      counter(-225.51,base,z,3.28,.96);
      b(-226.05,base+1.075,z,.53,.14,.40,teal,.022);
    }
    if(i!==2&&i!==3)for(const zz of [a+(c-a)*.27,a+(c-a)*.73])
      ceilingBay(-220,upper-.30,zz,11.9,Math.min(3.55,(c-a)*.25),i===0||i===5?0xcff1ec:0xffe3b5);
    if(i===0){ // Kitchen: galley runs, cold units, double preparation islands.
      for(const zz of [a+1.05,c-1.05])for(const x of [-227.4,-226.05]){
        solid(x,base+1.05,zz,1.20,2.1,.92,white,.045);
        b(x,base+.86,zz+.471,1.04,.024,.023,navy);
        b(x+.39,base+1.31,zz+.50,.061,.41,.07,navy,.011);
        b(x-.32,base+1.78,zz+.477,.23,.09,.023,screen,.015);
      }
      for(const dz of [-4.45,4.45]) {
        const zz=z+dz;
        counter(-221.2,base,zz,5.65,1.02);
        b(-221.2,base+1.03,zz,5.5,.056,1.0,m.zinc,.023);
        b(-222.4,base+1.064,zz,.82,.018,.61,navy,.013);
        for(const dx of [-.24,.24])cylinder(group,m.zinc,.145,.029,-222.4+dx,base+1.08,zz,14);
        b(-220.4,base+1.071,zz,.58,.04,.52,oak,.015);
        for(const dx of [0,.31,.62])b(-219.35+dx,base+1.15,zz-.23,.19,.21,.22,teal,.025);
      }
      for(const zz of [a+.88,c-.88])counter(-216.3,base,zz,5.42,1.0);
    }else if(i===1){ // Dining room with legged tables, place settings and individual booths.
      for(const x of [-225.75,-221.6,-216.75])for(const dz of [-4.55,3.7]){
        const zz=z+dz;
        table(x,base,zz,2.04,1.23);
        for(const side of [-1,1]) {
          seat(x,base,zz+side*1.23,2.08,.72,-side,x<-223?coral:upholstery);
          for(const dx of [-.50,.50]){
            cylinder(group,white,.162,.031,x+dx,base+.925,zz+side*.34,18);
            cylinder(group,glass,.052,.107,x+dx+.24,base+.967,zz+side*.14,12);
            b(x+dx-.24,base+.92,zz+side*.33,.09,.022,.24,linen,.011);
          }
        }
        cylinder(group,brass,.06,.18,x,base+1.0,zz,12);
        cylinder(group,light,.135,.09,x,base+1.12,zz,16);
      }
      for(const zz of [a+.3,c-.3]){b(-220,base+.86,zz,16.4,1.68,.035,wood);b(-220,base+1.70,zz,16.6,.075,.12,teal);}
      planter(-212.3,base,-72.3,.85,.74);planter(-212.3,base,-60.95,.85,.74);
    }else if(i===2||i===3){
      const {headWall,nightstand:[nx,nz]}=westGuestCabins[i-2];
      bed(-223.45,base,headWall+1.19,i===2?coral:blue,i===2?1.82:1.35);
      bed(-218.8,base,headWall+1.19,blue);
      nightstand(nx,base,nz);nightstand(-217.55,base,nz);
      b(-220,base+.46,headWall+.117,17.34,.88,.037,cabinPanels[i-2]);
      b(-220,base+.905,headWall+.137,17.3,.054,.065,wood);
      b(-220,upper-.245,(a+c)/2,17.32,.045,c-a-.26,ceiling);
      cabinFeature(-223.3,base,headWall+.18,3.92,1,i===2?coral:blue);
      cabinFeature(-217.7,base,headWall+.18,3.78,1,i===2?upholstery:blue);
      bench(-217,base,c-1.0,3.8);counter(-221,base,c-.67,2.1,.76);
      console(-221.42,base+1.01,c-.68);
      wardrobe(-228.43,base,z+3.7,i===2?'d':'e');
      b(-219.4,base+.041,headWall+5.24,5.2,.016,2.1,aisle,.006);
      for(const x of [-225,-216.5])ceilingBay(x,upper-.314,z+.12,2.8,3.5,0xffe3bc);
    }else if(i===4){ // Screening room: seats face the screen across an open aisle.
      b(-228.76,base+1.6,z,.10,3.0,c-a-.24,navy,.03);
      b(-228.53,base+1.83,z,.16,2.12,9.25,navy,.07);
      b(-228.43,base+1.84,z,.054,1.88,8.9,blackGlass,.03);
      b(-228.394,base+1.14,z,.022,.055,8.1,screen,.008);
      counter(-212.85,base,-7.2,2.1,.87);
      console(-213.44,base+1.01,-7.2);
      for(const x of [-221,-217,-214.5])for(const dz of [-5.0,5.0])theaterRow(x,base,z+dz);
      for(const zz of [a+.17,c-.17])for(const x of [-225,-222,-219,-216,-213]){b(x,base+1.8,zz,2.1,2.6,.09,blue,.04);b(x,base+.20,zz,1.6,.065,.12,light);}
      for(const dz of [-2.2,2.2])b(-220,base+.027,z+dz,15.2,.015,.075,coral);
    }else if(i===5){ // Laundry: individual drums, folded linen shelves and sorting table.
      for(const x of [-226,-223.8,-221.6,-219.4])for(const side of [-1,1]){
        const zz=z+side*4.5, front=zz-side*.65;
        solid(x,base+.68,zz,1.55,1.36,1.25,white,.06);
        for(const [r,d,mat] of [[.437,.075,m.zinc],[.358,.098,navy],[.286,.12,blackGlass]] as const){
          const drum=cylinder(group,mat,r,d,x,base+.70,front,22);drum.rotation.x=Math.PI/2;
        }
        b(x,base+1.20,front,1.32,.13,.075,navy,.018);
        b(x-.35,base+1.21,front-side*.047,.39,.065,.018,screen,.009);
      }
      counter(-215,base,z+4.5,3.5,1.0);
      for(const x of [-216,-215,-214])for(let i=0;i<3;i++)
        b(x,base+1.052+i*.078,z+4.5,.65-i*.03,.082,.57,[linen,blue,coral][i],.030);
    }else if(i===6){ // Crew mess.
      for(const dz of [-4.25,4.1]){
        table(-221,base,z+dz,2.7,1.1);
        for(const side of [-1,1])seat(-221,base,z+dz+side*1.04,2.8,.64,-side,blue,side===Math.sign(dz));
        counter(-216.5,base,z+dz,2.3,1.0);
        for(const dx of [-.65,.55]){
          cylinder(group,white,.13,.028,-221+dx,base+.925,z+dz,16);
          cylinder(group,teal,.065,.106,-221+dx+.21,base+.966,z+dz+.10,12);
        }
        stowage(-214.8,base,z+Math.sign(dz)*6.2,2.12,-Math.sign(dz),'supplies');
      }
    }else{
      for(const x of [-225.8,-220.7,-215.6])for(const dz of [-3.17,3.17]){
        stowage(x,base,z+dz,2.78,-Math.sign(dz),'crates');
      }
    }
  }
  // Forward and aft rooms leave clear transverse links around the original block.
  openingX(-206,z1,-75,base,H,[-83],2.4);openingX(-191,z1,-75,base,H,[-83],2.2);wallZ(-75,-206,-191,base,H);
  counter(-202,base,-83,2.8,.9);
  for(const side of [-1,1]){
    seat(-198,base,-83+side*5.2,4.8,.94,-side,side>0?blue:coral);
    table(-198,base,-83+side*3.4,1.65,.80);
    planter(-193.4,base,-83+side*6.1,.89,.80);
    ceilingBay(-198.5,upper-.29,-83+side*3.65,8,2.9);
  }
  b(-198.5,base+.023,-83,12,.027,13,carpet);
  wallX(-206,16,z2,base,H);openingX(-192,16,z2,base,H,[23,36],2.3);
  wallZ(16,-206,-192,base,H);wallZ(30,-206,-192,base,H);
  b(-199,base+.018,23,13.68,.025,13.68,aisle);
  counter(-201,base,23,3.4,.99);
  console(-202.08,base+1.01,22.97);
  seat(-197,base,18.95,3.1,.79,1,coral);
  table(-197,base,20.25,1.65,.6);
  stowage(-202.90,base,16.62,4.6,1,'supplies');
  lockers(-202.52,base,29.43,5,-1);
  cabinFeature(-197,base,16.21,4.26,1,upholstery);
  ceilingBay(-199.1,upper-.29,23.1,6.37,4.2,0xffe1b4);
  b(-199,base+.019,36,13.64,.028,11.68,cabinFloors[1]);
  counter(-201,base,36,2.5,.83);
  bed(-196.5,base,39.95,blue);bed(-196.5,base,32.3,carpet);
  for(const x of [-196.5,-200])cabinFeature(x,base,30.19,2.62,1,blue);
  lockers(-203.35,base,30.61,5,1);
  table(-202.35,base,40.16,2.76,.75);
  seat(-202.35,base,38.97,2.30,.64,1,blue,false);
  ceilingBay(-198.3,upper-.29,35.85,6.4,3.1,0xffe2b1);

  // Upper deck slab has a true stair well. The stair is a single graded walk surface;
  // tread strips add geometry without changing the continuous collision.
  const stairX1=-204,stairX2=-200,stairLow=1,stairHigh=-13;
  // Two stair openings in one real slab plan. The second connects both decks at the bow.
  const bowStair={x1:-190.35,x2:-186.45,z1:-87,z2:-73};
  let patches=[{x1,x2,z1,z2}];
  for(const hole of [{x1:stairX1,x2:stairX2,z1:stairHigh,z2:stairLow},bowStair])patches=patches.flatMap(p=>{
    const a=Math.max(p.x1,hole.x1),c=Math.min(p.x2,hole.x2),d=Math.max(p.z1,hole.z1),e=Math.min(p.z2,hole.z2);
    return a>=c||d>=e?[p]:[{...p,x2:a},{...p,x1:c},{x1:a,x2:c,z1:p.z1,z2:d},{x1:a,x2:c,z1:e,z2:p.z2}].filter(q=>q.x2-q.x1>.01&&q.z2-q.z1>.01);
  });
  for(const p of patches)slab(p.x1,p.x2,p.z1,p.z2,upper,m.concrete);
  const g=(upper-base)/(stairHigh-stairLow);incline(stairX1,stairX2,stairHigh,stairLow,2,stairLow,base,g,navy);
  for(let z=stairHigh+.22;z<stairLow;z+=.52)b(-202,base+(z-stairLow)*g+.025,z,3.65,.025,.10,safety);
  for(const x of [stairX1+.07,stairX2-.07])slopedHandrail(x,stairLow,stairHigh,base,g);
  for(const x of [stairX1,stairX2])rail(x,stairHigh+.1,x,stairLow,upper,true);rail(stairX1,stairLow,stairX2,stairLow,upper);
  const bowGrade=(upper-base)/(bowStair.z1-bowStair.z2);incline(bowStair.x1,bowStair.x2,bowStair.z1,bowStair.z2,2,bowStair.z2,base,bowGrade,navy);
  for(let z=bowStair.z1+.22;z<bowStair.z2;z+=.52)b((bowStair.x1+bowStair.x2)/2,base+(z-bowStair.z2)*bowGrade+.025,z,3.6,.025,.10,safety);
  slopedHandrail(bowStair.x1+.07,bowStair.z2,bowStair.z1,base,bowGrade);
  rail(bowStair.x1,bowStair.z1+.1,bowStair.x1,bowStair.z2,upper,true);
  rail(bowStair.x2,bowStair.z1+.1,bowStair.x2,bowStair.z2,upper);rail(bowStair.x1,bowStair.z2,bowStair.x2,bowStair.z2,upper);
  for(const x of [x1,x2])rail(x+.03*(x===x1?1:-1),z1,x+.03*(x===x1?1:-1),z2,upper);for(const z of [z1,z2])rail(x1,z,x2,z,upper);
  for(let z=-65;z<4;z+=5){b(-188.75,upper+.009,z,.075,.018,3.8,teal);if(z%2===0)lamp(-188.6,upper-.26,z);}
  // Upper lookout, shaded service room, deck seats and a closed bridge silhouette.
  const ux1=-203,ux2=-193,uz1=-65,uz2=-54;
  windowWall(ux1,uz1,uz2,upper,2.85,[-61.9,-56.9],2.45);
  openingX(ux2,uz1,uz2,upper,2.85,[-59],2.2);
  wallZ(uz1,ux1,ux2,upper,2.85);wallZ(uz2,ux1,ux2,upper,2.85);
  slab(ux1-.15,ux2+.15,uz1-.15,uz2+.15,upper+2.95,white);
  b(-198,upper+.019,-59.5,9.63,.025,10.62,serviceTile);
  counter(-199,upper,-59,2.58,.79);
  console(-199.78,upper+1.012,-59.02);
  stowage(-199.64,upper,-64.43,4.85,1,'supplies');
  lockers(-197.8,upper,-54.59,5,-1);
  stowage(-201.62,upper,-54.63,2.25,-1,'linen');
  ceilingBay(-197.65,upper+2.62,-59.5,4.40,3.81,0xc7f0ec);

  counter(-192.8,upper,-19,1.8,.74);
  b(-197.7,upper+.017,-35,13.6,.023,24,blueDeck);
  for(const z of [-42.6,-34.9,-27.2]){
    seat(-197.75,upper,z-1.65,3.1,.78,1,blue);
    table(-197.75,upper,z,1.85,.73);
    seat(-197.75,upper,z+1.65,3.1,.78,-1,upholstery);
    planter(-203.98,upper,z-.70,1.17,.71);
  }
  for(const x of [-204.9,-190.5])for(const z of [-47,-39,-31,-23])
    solid(x,upper+1.29,z,.17,2.58,.20,teal,.017);
  for(const z of [-59,-35,-9]){const ring=mesh(group,new THREE.TorusGeometry(.36,.08,8,24),coral);ring.rotation.y=Math.PI/2;ring.position.set(x2-.16,upper+.72,z);for(const dz of [-.32,.32])b(x2-.16,upper+.72,z+dz,.18,.12,.12,white,.02);}
  solid(-197.7,upper+2.66,-35,14.7,.18,24.5,white,.05);
  for(const z of [-46.96,-39,-31,-23.04]){
    b(-197.7,upper+2.54,z,14.5,.095,.19,navy,.014);
    b(-197.7,upper+2.475,z,9.4,.038,.066,light,.006);
    for (const x of [-200.6,-194.8]) {
      const fixture = new THREE.PointLight(0xffe3bd, 13, 6.3, 2);
      fixture.position.set(x,upper+2.29,z);
      group.add(fixture);
    }
  }
  // Higher bridge and distinctive profile, with navigation glass rather than signage.
  solid(-209,upper+2.5,-86.5,27,4.9,8.0,white,.22);b(-209,upper+3.5,-90.53,23,1.55,.08,blue,.04);b(-209,upper+3.87,-82.44,23,1.4,.08,glass,.05);
  for(const x of [-220,-215,-210,-205,-200])b(x,upper+3.5,-90.6,.15,1.65,.09,white);
  b(-209,upper+5.03,-86.5,29,.24,8.6,teal,.08);cylinder(group,navy,.15,5.5,-210,upper+7.8,-86.5,12);b(-210,upper+9.35,-86.5,4.2,.19,.21,white);
  for(const x of [-215,-204]){solid(x,upper+2.8,-74,3.9,5.6,3.4,navy,.23);b(x,upper+4.95,-74,4.2,1.15,3.7,coral,.15);}
  // Long, separate port side rooms on the upper promenade.
  function upperRoom(a:number,c:number,z:number,kind:'library'|'cafe'){
    const ax=-227,cx=-208,library=kind==='library';
    const mid=(a+c)/2;
    windowWall(ax,a,c,upper,3.05,[a+2.7,a+7.2,c-7.2,c-2.7],3.12);
    openingX(cx,a,c,upper,3.05,[z],2.6);
    wallZ(a,ax,cx,upper,3.05);wallZ(c,ax,cx,upper,3.05);
    slab(ax-.22,cx+.22,a-.22,c+.22,upper+3.25,white);
    b((ax+cx)/2,upper+3.19,mid,cx-ax+.6,.16,c-a+.6,teal,.045);
    b(-217.5,upper+.019,mid,17.6,.026,c-a-.5,library?aisle:deck);
    b(ax+.111,upper+.64,mid,.044,1.12,c-a-.32,oak);
    b(ax+.147,upper+1.21,mid,.078,.043,c-a-.32,brass,.007);
    counter(-224,upper,z,2.6,.9);
    planter(-209.5,upper,a+1.02,1.2,.72);
    planter(-209.5,upper,c-1.07,1.2,.72);
    for(const zz of [a+4,mid,c-4])ceilingBay(-218,upper+2.91,zz,9.15,3.38);

    if(library) {
      for(const [zz,front] of [[a+.62,1],[c-.62,-1]])for(const x of [-224,-220.6,-217.2,-213.8]) {
        solid(x,upper+1.11,zz,3.03,2.22,.62,oak,.034);
        for(let i=0;i<3;i++) {
          const level=.32+i*.59;
          b(x,upper+level+.227,zz+front*.32,2.84,.45,.034,navy,.01);
          b(x,upper+level,zz+front*.40,2.96,.085,.24,wood,.016);
          for(let j=0;j<9;j++){
            if((i+j)%6===1)continue;
            const bookHeight=.28+((i+j*3)%5)*.041;
            b(x+(j-4)*.287,upper+level+.045+bookHeight/2,zz+front*.433,.155+(j%3)*.04,bookHeight,.13,
              [coral,teal,linen,blue][(i+j)%4],.011);
          }
        }
      }
      for(const zz of [-57.6,-52.6]) {
        seat(-224.45,upper,zz,2.4,.80,1,blue);
        table(-224.45,upper,zz+1.18,1.32,.68);
        seat(-224.45,upper,zz+2.22,2.4,.70,-1,coral,false);
      }
      table(-215.7,upper,-54.8,2.3,1.25);
      for(const side of [-1,1])seat(-215.7,upper,-54.8+side*1.12,1.66,.58,-side,upholstery,false);
    } else {
      b(-217.5,upper+.041,z,17.1,.016,1.52,aisle);
      for(const x of [-224,-218.5,-213.15])for(const zz of [a+4.1,c-4.1]){
        table(x,upper,zz,1.55,1.0);
        for(const side of [-1,1])seat(x,upper,zz+side*1.03,1.53,.64,-side,x<-221?coral:upholstery);
        cylinder(group,white,.085,.125,x+.26,upper+.973,zz,14);
        cylinder(group,brass,.13,.046,x-.23,upper+.929,zz,16);
      }
      for(const [x,zz] of [[-216.6,-36],[-220.6,-29.65]]) {
        table(x,upper,zz,1.06,.82);
        for(const side of [-1,1])seat(x,upper,zz+side*.88,.79,.63,-side,blue,false);
        cylinder(group,white,.086,.102,x+.16,upper+.961,zz,14);
        b(x-.19,upper+.923,zz+.04,.18,.024,.16,coral,.011);
      }
      counter(-219.1,upper,c-1.04,4.2,.78);
      for(const x of [-220.3,-219.25,-218.3]) {
        b(x,upper+1.17,c-1.02,.65,.33,.57,navy,.044);
        b(x,upper+1.22,c-1.32,.48,.09,.04,screen,.015);
      }
    }
  }
  upperRoom(-70,-47,-64,'library');upperRoom(-43,-22,-33,'cafe');
  // Aft superstructure: two interior halls plus a true roof observation deck.
  const sun=shipLevels.sun,{minX:ax,maxX:cx,minZ:az,maxZ:cz}=sunDeck;
  wallX(ax,az,cz,upper,3.35);openingX(cx,az,cz,upper,3.35,[22,34],2.6);wallZ(az,ax,cx,upper,3.35);wallZ(28,ax,cx,upper,3.35);wallZ(cz,ax,cx,upper,3.35);
  for(const z of [17,26,30.6,37.1]){b(cx+.11,upper+2.0,z,.028,1.45,2.5,blue,.035);b(cx+.13,upper+2.27,z,.02,.52,2.25,glass,.025);}
  counter(-216,upper,22,3.1,1.0);
  b(-208,upper+.021,21,23.6,.029,12.8,deck);
  b(-204.85,upper+.043,22.0,13.5,.016,4.3,parquet);
  for(const side of [-1,1]){
    b(-204.85,upper+.054,22+side*2.08,13.36,.015,.038,brass);
    b(-204.85+side*6.68,upper+.054,22,.038,.015,4.16,brass);
  }
  solid(-217.62,upper+.185,16.31,3.95,.37,3.78,oak,.047);
  b(-217.66,upper+1.63,14.17,3.5,2.39,.105,navy,.05);
  b(-217.62,upper+1.94,14.24,3.13,1.45,.036,blackGlass,.039);
  for(const x of [-211,-205,-199]){
    seat(x,upper,15.75,3.32,.84,1,coral);
    table(x,upper,17.03,1.31,.78);
    table(x,upper,25.25,1.31,.78);
    seat(x,upper,26.7,2.01,.67,-1,upholstery);
  }
  for(const x of [-215.3,-210.8,-206.3,-201.8,-197.3]) {
    b(x,upper+1.35,27.86,3.9,2.20,.083,oak,.047);
    b(x,upper+1.51,27.803,3.66,1.73,.047,blue,.039);
    b(x,upper+1.47,27.764,.102,.63,.054,brass,.019);
    b(x,upper+1.48,27.731,.058,.47,.025,readingLight,.012);
  }
  planter(-194.5,upper,15.2,1.25,.76);
  for(const x of [-212,-205,-198])ceilingBay(x,upper+3.11,21.5,4.1,7.75);
  counter(-216,upper,34,2.6,.95);
  b(-207,upper+.019,33.65,24.5,.027,9.7,serviceTile);
  const belt=finish(0x384b54,'rubber');
  for(const x of [-210,-205,-200])for(const z of [30.65,37]){
    solid(x,upper+.135,z,2.18,.27,.91,navy,.044);
    b(x+.09,upper+.293,z,1.83,.05,.635,belt,.025);
    for (const side of [-1,1]) {
      b(x+.06,upper+.312,z+side*.382,1.92,.065,.085,m.zinc,.013);
      b(x+.74,upper+.345,z+side*.380,.15,.016,.048,safety,.005);
      solid(x-.84,upper+.69,z+side*.345,.088,1.13,.082,m.zinc,.020);
      solid(x-.38,upper+1.095,z+side*.345,.91,.07,.087,belt,.025);
    }
    b(x-.86,upper+.37,z,.40,.21,.77,navy,.044);
    solid(x-.88,upper+1.26,z,.30,.33,.70,navy,.051);
    b(x-.717,upper+1.30,z,.028,.145,.46,screen,.016);
    for(const dz of [-.15,0,.15])b(x-.709,upper+1.188,z+dz,.024,.032,.064,dz===0?coral:m.zinc,.006);
  }
  for(const x of [-212,-205,-198])ceilingBay(x,upper+3.11,33.7,4.1,5.8,0xcdf5ed);
  slab(ax,cx,az,cz,sun,m.concrete);slab(-224,ax,25,cz,sun,m.concrete);
  const sunGrade=(sun-upper)/15;incline(-224,ax,10,25,2,10,upper,sunGrade,navy);
  for(let z=10.25;z<25;z+=.52)b(-222,upper+(z-10)*sunGrade+.025,z,3.65,.025,.1,safety);
  rail(-224,25,-224,cz,sun);rail(-224,cz,cx,cz,sun);rail(cx,az,cx,cz,sun);rail(ax,az,cx,az,sun);rail(ax,az,ax,25,sun);
  for(const x of [-224,ax])slopedHandrail(x,10,25,upper,sunGrade);
  counter(-211,sun,33,2.4,.9);
  for(const [z,facing] of [[17.85,1],[36.63,-1]]){
    b(-206.55,sun+.025,z,23.9,.037,3.9,deck);
    solid(-206.5,sun+2.55,z,22.15,.16,2.46,white,.04);
    for(const x of [-217,-206.5,-196]){
      solid(x,sun+1.26,z+facing*.84,.18,2.52,.19,navy,.022);
      b(x,sun+2.45,z,.19,.15,2.44,teal,.021);
    }
    for(const x of [-214,-202]){
      seat(x,sun,z-facing*.58,2.9,.8,facing,blue);
      table(x,sun,z+facing*.93,1.48,.67);
    }
  }
  for(const z of [23,29,35])for(const x of [-218.55,-194.15])deckLight(x,sun,z);
  planter(-195.25,sun,26.66,1.27,.94);
  planter(-217.78,sun,31.50,1.32,.90);
  seat(-196.85,sun,31.60,2.35,.78,1,upholstery);
  table(-196.85,sun,32.92,1.38,.64);
  // Covered rescue craft hang outside the outer railing; deck equipment is real volume.
  for(const z of [-41,3,33]){b(x1-1.7,upper+.6,z,2.6,1.4,7.8,coral,.34);b(x1-1.7,upper+1.32,z,2.65,.25,7.5,white,.10);for(const dz of [-3,3])strut(group,m.zinc,new THREE.Vector3(x1,upper+2.6,z+dz),new THREE.Vector3(x1-1.7,upper+1.45,z+dz),.11);}
  for(const z of [-79,-31,29]){solid(-187.65,upper+3.0,z,2.45,1.23,6.7,coral,.31);b(-187.65,upper+3.67,z,2.5,.19,6.35,white,.09);for(const dz of [-2.7,2.7]){solid(-186.54,upper+2.25,z+dz,.12,4.5,.16,navy);strut(group,m.zinc,new THREE.Vector3(-186.54,upper+4.42,z+dz),new THREE.Vector3(-187.65,upper+3.71,z+dz),.09);}}
  for(let z=-65;z<5;z+=6){lamp(-188.7,upper-.27,z);if(z<-14)lamp(-198,upper-.27,z);}

  // Landside terminal: distinctive glass-fronted waiting hall with two portals.
  const tx1=-153,tx2=-122,tz1=-96,tz2=-73;
  for(const x of [tx1,tx2])windowWall(x,tz1,tz2,0,3.8,[-92.3,-86.9,-81.7,-76.6],3.45);
  openingZ(tz1,tx1,tx2,0,3.8,-137.5,4.5,white);openingZ(tz2,tx1,tx2,0,3.8,-137.5,4.5,white);
  b(-137.5,.016,-84.5,30.6,.035,22.7,serviceTile);
  b(-137.5,.046,-84.5,4.25,.018,22.66,aisle);
  solid(-137.5,4.0,-84.5,32,.4,24.0,white,.055);b(-137.5,4.36,-84.5,33,.3,24.7,teal,.08);
  counter(-149,0,-83,3.3,.9);
  counter(-128,0,-90,3.6,.9);console(-129.13,1.013,-90);
  for(const x of [-144,-131])for(const z of [-87,-78.2]){
    seat(x,0,z-1.22,3.1,.78,1,blue);
    seat(x,0,z+1.22,3.1,.78,-1,upholstery);
    table(x,0,z,1.66,.63);
  }
  for(const z of [-94.9,-74.27])for(const x of [-144.8,-130.8])planter(x,0,z,1.55,.63);
  stowage(-149,0,-94.9,4.56,1,'crates');
  lockers(-126.2,0,-74.16,4,-1);
  for(const x of [-144.5,-137.5,-130.5])for(const z of [-90.2,-78.6])
    ceilingBay(x,3.69,z,3.32,5.88,0xe0fff2);
  for(const x of [-150,-146,-129,-125])b(x,.02,-71.7,.18,.025,2.5,safety);
  // Repair shed has open frontage and an independent work surface.
  const rx1=-169,rx2=-158,rz1=19,rz2=35;
  wallX(rx1,rz1,rz2,0,3.2,navy);wallX(rx2,rz1,rz2,0,3.2,navy);wallZ(rz2,rx1,rx2,0,3.2,navy);
  for(const x of [rx1+.25,rx2-.25])solid(x,1.6,rz1,.27,3.2,.30,navy);
  solid(-163.5,3.34,27,11.8,.25,16.7,teal);counter(-166,0,31.4,2.4,.95);
  for(const [i,z] of [24,27,33].entries()){
    solid(-168.25,.62,z,.82,1.24,.85,navy,.045).visible=false;
    const cabinet=makeStorageCabinet(.85,1.24,.82,i);
    cabinet.position.set(-168.25,0,z);
    cabinet.rotation.y=Math.PI/2;
    group.add(cabinet);
  }
  for(const z of [22.2,29.25])ceilingBay(-164,3.105,z,2.72,3.25,0xd8f2e8);
  // Dispatch office: ground floor and an open two-storey stair/landing.
  const {minX:dx1,maxX:dx2,minZ:dz1,maxZ:dz2}=dispatchOffice,dy=dispatchUpperY;
  wallX(dx1,dz1,dz2,0,3.28,white);wallX(dx2,dz1,dz2,0,3.28,white);openingZ(dz1,dx1,dx2,0,3.28,-141,3.2);openingZ(dz2,dx1,dx2,0,3.28,-141,3.2);counter(-150,0,49.5,2.6,.76);bench(-134,0,41,3.0);
  wallX(-138.2,46.35,dz2,0,3.22,navy);
  openingZ(46.35,-138.2,dx2,0,3.22,-133.9,2.36,navy);
  counter(-132,0,51.1,1.95,.82);
  for(const z of [47.9,50.15,52.55]) {
    solid(-137.47,1.03,z,.86,2.06,1.57,teal,.055);
    for(const y of [.54,1.08,1.61])b(-136.99,y,z,.085,.16,1.31,navy);
  }
  lamp(-133.65,3.11,49.7);
  const sx=-152,ex=-148,lo=39,hi=51,grad=dy/(hi-lo);incline(sx,ex,lo,hi,2,lo,0,grad,navy);for(let z=lo+.25;z<hi;z+=.55)b(-150,(z-lo)*grad+.025,z,3.65,.025,.095,safety);
  slab(dx1,dx2,hi,dz2,dy,m.concrete);slab(dx1,sx,dz1,hi,dy,m.concrete);slab(ex,dx2,dz1,hi,dy,m.concrete);slab(sx,ex,dz1,lo,dy,m.concrete);rail(sx,lo,sx,hi-.05,dy,true);rail(ex,lo,ex,hi-.05,dy,true);rail(sx,lo,ex,lo,dy);
  const shoreWindow = new THREE.MeshStandardMaterial({ color: 0x9dd4e5, transparent: true, opacity: .23, depthWrite: false, roughness: .24 });
  wallX(dx1,dz1,dz2,dy,.89,teal);
  solid(dx1,dy+1.70,(dz1+dz2)/2,.09,1.62,dz2-dz1,shoreWindow);
  wallX(dx1,dz1,dz2,dy+2.51,.49,white);
  for(const z of [38.1,41.8,45.4,49.0,52.8])b(dx1,dy+1.70,z,.26,1.66,.14,teal);
  b(dx1+.12,dy+.92,45.5,.25,.085,16.8,wood);
  wallX(dx2,dz1,dz2,dy,3.0,white);wallZ(dz1,dx1,dx2,dy,3.0,teal);wallZ(dz2,dx1,dx2,dy,3.0,white);solid(-142,dy+3.13,45.5,24.6,.26,17.6,white);counter(-137,dy,49.8,2.9,.8);bench(-138,dy,42,3.2);for(const x of [-150,-146,-138,-134]){b(x,dy+1.76,dz1-.105,3.1,1.2,.035,blue);b(x,dy+1.76,dz2+.105,3.1,1.2,.035,blue);}lamp(-139,dy+2.8,49);
}
