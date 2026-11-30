import * as THREE from 'three';

const bands = new THREE.DataTexture(new Uint8Array([30, 42, 85, 148, 208, 255]), 6, 1, THREE.RedFormat);
bands.minFilter = bands.magFilter = THREE.NearestFilter;
bands.unpackAlignment = 1;
bands.needsUpdate = true;

export function enamel(color: THREE.ColorRepresentation) {
  return new THREE.MeshToonMaterial({ color, gradientMap: bands });
}

const metres = { asphalt:2.5, concrete:2, paving:2, plaster:2, panel:1.6, metal:1.2, paint:1.5,
  wood:1.2, tile:1.2, rubber:.6, fabric:.45, carpet:.9, cardboard:.8, ceiling:1.2, brick:1.5, deck:1.2 } as const;
export type Finish = keyof typeof metres;
const size=64;
const maps = new Map<Finish, THREE.DataTexture>();
const relief = new Map<Finish, THREE.DataTexture>();
const withRelief = new Set<Finish>(['concrete','paving','panel','wood','tile','rubber','brick','fabric','carpet','metal','deck']);
const wrap = (value:number, unit:number) => ((value%unit)+unit)%unit;

function grit(x:number,y:number,seed:number) {
  let value=Math.imul(x+211+seed*31,2654435761)^Math.imul(y+541+seed*67,2246822507);
  value=Math.imul(value^(value>>>16),668265261);
  return ((value^(value>>>15))>>>0)/4294967296;
}

function cloud(x:number,y:number,period:number,seed:number) {
  const u=x*period/size, v=y*period/size;
  const ix=Math.floor(u), iy=Math.floor(v), fx=u-ix, fy=v-iy;
  const tx=fx*fx*(3-2*fx), ty=fy*fy*(3-2*fy);
  const at=(i:number,j:number)=>grit(wrap(i,period),wrap(j,period),seed);
  const lerp=THREE.MathUtils.lerp;
  return lerp(lerp(at(ix,iy),at(ix+1,iy),tx),lerp(at(ix,iy+1),at(ix+1,iy+1),tx),ty);
}

function pixelTexture(pixels:Uint8Array<ArrayBuffer>, name:string, color=false) {
  const map=new THREE.DataTexture(pixels,size,size);
  map.name=name;
  map.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.minFilter=THREE.NearestMipmapLinearFilter;
  map.magFilter=THREE.NearestFilter;
  map.generateMipmaps=true;
  map.anisotropy=color?4:1;
  map.needsUpdate=true;
  return map;
}

export function finishMap(kind: Finish) {
  const existing=maps.get(kind);
  if(existing)return existing;
  const pixels=new Uint8Array(size*size*4);
  const channel=(n:number)=>THREE.MathUtils.clamp(Math.round(n/4)*4,0,255);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const grain=grit(x,y,9), broad=cloud(x,y,4,21), fine=cloud(x,y,11,17);
    const tone=Math.round((broad*.55+fine*.30+grain*.15)*5)/5;
    let shade=255, tint=0;
    switch(kind){
      case 'asphalt':
        shade=214+tone*36-(grain<.12?22:0)+(grain>.89?18:0)-(broad<.26&&fine<.42?13:0);
        break;
      case 'concrete':
        shade=226+tone*24-(grain<.07?20:0)-(x===0||y===0?29:0)+(x===1||y===1?9:0);
        break;
      case 'paving':
        shade=226+tone*27+(x<2||y<2?-39:x===2||y===2?10:0)-(broad<.26?10:0);
        break;
      case 'plaster':
        shade=238+tone*13-(grain<.025?10:0)-(broad<.23?5:0);
        break;
      case 'panel':
        shade=231+tone*24+(x===0||y===0?-36:x===1||y===1?10:0);
        if((x===4||x===59)&&(y===4||y===59))shade=177;
        break;
      case 'metal':
        shade=232+Math.floor(cloud(x,y,8,32)*4)*5+(grit(0,y,4)-.5)*10-(grain<.06?16:0);
        break;
      case 'paint':
        shade=232+tone*23;
        if((x<2||y>61)&&fine<.35){shade-=35;tint=5;}
        else if(grain>.97&&broad<.5)shade-=25;
        break;
      case 'wood': case 'deck': {
        const width=kind==='wood'?16:8, row=Math.floor(y/width), edge=y%width;
        const grain=grit(Math.floor(x/8),Math.floor((y+Math.sin(x*.16)*1.8)/2),31);
        shade=221+grit(0,row,12)*19+(grain>.66?15:grain<.28?-13:0);
        shade+=edge===0?-42:edge===1?10:0;
        if((x+row%2*32)%64===0)shade-=21;
        tint=4;
        break;
      }
      case 'tile': {
        const u=x%16,v=y%16;
        shade=u===0||v===0?195:u===1||v===1?226:u===15||v===15?232:240+grit(x>>4,y>>4,45)*11;
        break;
      }
      case 'rubber': {
        const u=(x+y)%12, v=wrap(x-y,12);
        shade=214+tone*24+(v>2&&v<10?(u<2?23:u===2?-15:0):0);
        break;
      }
      case 'fabric': shade=230+tone*19+(x%2===0?7:-7)+(y%3===0?5:0);break;
      case 'carpet': {
        const u=x%24,v=y%24;
        shade=218+tone*16+((x+y)%5===0?13:0);
        if((u<2&&v>5&&v<19)||(v<2&&u>5&&u<19))shade-=19;
        break;
      }
      case 'cardboard':
        shade=226+tone*21-(x%4===0?7:0)-(x===0||y===0?24:0);
        tint=6;
        break;
      case 'ceiling': {
        const u=x%16,v=y%16;
        shade=u===0||v===0?206:u===1||v===1?233:x%4===2&&y%4===2?225:247;
        break;
      }
      case 'brick': {
        const row=y>>3, shifted=x+row%2*8, u=shifted%16, v=y%8;
        shade=215+grit(shifted>>4,row,52)*31;
        if(u===0||v===0){shade=181;tint=-4;}
        else shade+=u===1||v===1?12:v===7?-10:0;
        break;
      }
    }
    const i=(y*size+x)*4;
    pixels.set([channel(shade+tint),channel(shade),channel(shade-tint),255],i);
  }
  const map=pixelTexture(pixels,'saltport-pixel-'+kind,true);
  maps.set(kind,map);
  return map;
}

function normalMap(kind:Finish,map:THREE.DataTexture) {
  const existing=relief.get(kind);
  if(existing)return existing;
  const pixels=new Uint8Array(size*size*4), color=map.image.data!;
  const height=(x:number,y:number)=>color[(wrap(y,size)*size+wrap(x,size))*4]/255;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const dx=(height(x-1,y)-height(x+1,y))*1.9, dy=(height(x,y-1)-height(x,y+1))*1.9;
    const length=Math.hypot(dx,dy,1);
    pixels.set([dx,dy,1].map(value=>Math.round((value/length*.5+.5)*255)),(y*size+x)*4);
    pixels[(y*size+x)*4+3]=255;
  }
  const normal=pixelTexture(pixels,'saltport-relief-'+kind);
  relief.set(kind,normal);
  return normal;
}

export function finish(color: THREE.ColorRepresentation, kind: Finish, worldTile:number=metres[kind]) {
  const material=enamel(color);
  const map=finishMap(kind);
  material.map=map;
  material.userData.finishMetres=worldTile;
  if(withRelief.has(kind)){
    material.normalMap=normalMap(kind,map);
    material.normalScale.setScalar(kind==='fabric'||kind==='carpet'?.22:kind==='concrete'?.34:.45);
  }
  return material;
}

export function paving(color: number) {
  return finish(color,'paving');
}

export function createMaterialLibrary() {
  return {
    asphalt: finish(0x465978,'asphalt'), concrete: finish(0xa7bbce,'concrete'), zinc: finish(0xc3deeb,'metal'),
    steel: finish(0x354969,'paint'), rubber: finish(0x202946,'rubber'), timber: finish(0xe9ac72,'wood'),
    safety: finish(0xff8357,'paint'), ceramic: finish(0xe1e9df,'plaster'),
  };
}

export type Materials = ReturnType<typeof createMaterialLibrary>;

export function emissive(color: number, intensity = 1.5) {
  const material = enamel(color);
  material.emissive.set(color);
  material.emissiveIntensity = intensity;
  return material;
}
