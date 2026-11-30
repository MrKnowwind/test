import * as THREE from 'three';
import { enamel,finish as surface,finishMap as surfaceTexture,type Finish as SurfaceKind } from '../world/detail/materialLibrary.ts';
import { itemSpecs,type ItemId } from '../raid/catalog.ts';

// Small props share the same quiet pixel finishes as the rooms, with a material
// scale appropriate to hand-sized objects rather than metre-sized walls.
const scales:Partial<Record<SurfaceKind,number>>={paint:.16,metal:.12,fabric:.085,rubber:.07,cardboard:.13,panel:.18,wood:.15};
const toonCache=new Map<string,THREE.MeshToonMaterial>(),standardCache=new Map<string,THREE.MeshStandardMaterial>();
export function itemPaint(color:THREE.ColorRepresentation,finish:SurfaceKind='paint'){
  const hex=new THREE.Color(color).getHex(),key=hex+'/'+finish;
  let m=toonCache.get(key);if(!m){m=surface(hex,finish,scales[finish]??.12);toonCache.set(key,m);}return m;
}
/** The character/viewmodel pipeline uses standard materials and its existing cel shader. */
export function itemPigment(color:THREE.ColorRepresentation,finish:SurfaceKind='paint',glow=0){
  const hex=new THREE.Color(color).getHex(),key=[hex,finish,glow].join('/');
  let m=standardCache.get(key);if(!m){m=new THREE.MeshStandardMaterial({color:hex,map:surfaceTexture(finish),roughness:finish==='metal'?.68:.88,metalness:finish==='metal'?.12:0,emissive:glow?hex:0,emissiveIntensity:glow});m.userData.itemFinish=finish;standardCache.set(key,m);}return m;
}

const font:Record<string,string[] >= {
  A:['01110','10001','10001','11111','10001','10001','10001'],B:['11110','10001','10001','11110','10001','10001','11110'],C:['01111','10000','10000','10000','10000','10000','01111'],D:['11110','10001','10001','10001','10001','10001','11110'],E:['11111','10000','10000','11110','10000','10000','11111'],F:['11111','10000','10000','11110','10000','10000','10000'],G:['01111','10000','10000','10111','10001','10001','01111'],H:['10001','10001','10001','11111','10001','10001','10001'],I:['111','010','010','010','010','010','111'],J:['00111','00010','00010','00010','10010','10010','01100'],K:['10001','10010','10100','11000','10100','10010','10001'],L:['10000','10000','10000','10000','10000','10000','11111'],M:['10001','11011','10101','10101','10001','10001','10001'],N:['10001','11001','10101','10011','10001','10001','10001'],O:['01110','10001','10001','10001','10001','10001','01110'],P:['11110','10001','10001','11110','10000','10000','10000'],Q:['01110','10001','10001','10001','10101','10010','01101'],R:['11110','10001','10001','11110','10100','10010','10001'],S:['01111','10000','10000','01110','00001','00001','11110'],T:['11111','00100','00100','00100','00100','00100','00100'],U:['10001','10001','10001','10001','10001','10001','01110'],V:['10001','10001','10001','10001','10001','01010','00100'],W:['10001','10001','10001','10101','10101','11011','10001'],X:['10001','10001','01010','00100','01010','10001','10001'],Y:['10001','10001','01010','00100','00100','00100','00100'],Z:['11111','00001','00010','00100','01000','10000','11111'],
  '0':['01110','10001','10011','10101','11001','10001','01110'],'1':['010','110','010','010','010','010','111'],'2':['01110','10001','00001','00110','01000','10000','11111'],'3':['11110','00001','00001','01110','00001','00001','11110'],'4':['00010','00110','01010','10010','11111','00010','00010'],'5':['11111','10000','10000','11110','00001','00001','11110'],'6':['01110','10000','10000','11110','10001','10001','01110'],'7':['11111','00001','00010','00100','01000','01000','01000'],'8':['01110','10001','10001','01110','10001','10001','01110'],'9':['01110','10001','10001','01111','00001','00001','01110'],
};
const symbols:Record<string,string[]>={
  medical:['00100','00100','11111','00100','00100'],research:['01110','01010','01010','10001','11111'],electronics:['01110','11111','11011','11111','01110'],mechanical:['10101','01110','11011','01110','10101'],shipping:['11111','10001','10101','10001','11111'],provisions:['00100','01010','10001','10001','01110'],personal:['01110','01010','00100','01110','01010'],documents:['11110','10010','10110','10010','11110'],nautical:['00100','01110','11111','01110','00100'],tactical:['10001','01010','00100','01010','10001'],ammo:['11111','10001','10101','10001','11111'],carry:['01110','10001','11111','10001','11111'],weapon:['00100','01110','11111','01110','00100'],protection:['11111','10001','10001','01010','00100'],
};
const labels=new Map<string,THREE.MeshToonMaterial>();
/** Fictional manufacturer marks; actual opaque pixel artwork, no external images or fonts. */
export function itemLabel(id:ItemId,mode:'light'|'dark'|'screen'='light'){
  const key=id+'/'+mode,cached=labels.get(key);if(cached)return cached;
  const w=64,h=40,bytes=new Uint8Array(w*h*4),spec=itemSpecs[id];
  const bg=mode==='light'?[226,226,209]:[35,57,67],fg=mode==='light'?[46,67,71]:[180,233,218],accent=new THREE.Color('art' in spec?spec.art:spec.color).getHex();
  const rgb=[accent>>16&255,accent>>8&255,accent&255];
  function rect(x:number,y:number,ww:number,hh:number,c:number[]){for(let py=y;py<y+hh;py++)for(let px=x;px<x+ww;px++){if(px<0||py<0||px>=w||py>=h)continue;const i=((h-1-py)*w+px)*4;bytes.set([c[0],c[1],c[2],255],i);}}
  function glyph(pattern:string[],x:number,y:number,scale:number,c:number[]){pattern.forEach((row,j)=>[...row].forEach((v,i)=>{if(v==='1')rect(x+i*scale,y+j*scale,scale,scale,c);}));}
  function write(s:string,x:number,y:number,scale:number,c:number[]){for(const ch of s){const p=font[ch];if(p){glyph(p,x,y,scale,c);x+=(p[0].length+1)*scale;}else x+=4*scale;}}
  const hash=[...id].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,0),word=id.split('-').map(s=>s[0]).join('').toUpperCase().slice(0,3);
  rect(0,0,w,h,bg);rect(0,0,w,3,mode==='light'?[93,111,109]:[20,43,49]);rect(1,3,4,h-4,rgb);rect(9,6,13,13,rgb);glyph(symbols[spec.tag]??symbols.shipping,10,7,2,fg);
  write(word.length>1?word:id.slice(0,3).toUpperCase(),26,7,2,fg);rect(9,23,45,2,fg);rect(9,28,23+hash%9,2,fg);rect(9,33,13+hash%13,2,fg);
  if(mode==='screen'){for(let i=0;i<5;i++)rect(36+i*4,33-(hash>>(i*3)&7),2,3+(hash>>(i*3)&7),rgb);}
  else{for(let i=0;i<7;i++)if((hash>>i)&1)rect(42+i*2,29,1,7,fg);}
  const texture=new THREE.DataTexture(bytes,w,h,THREE.RGBAFormat);texture.name='item-mark-'+key;texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
  const material=enamel(0xffffff);material.map=texture;material.userData.itemMark=id;material.userData.markMode=mode;labels.set(key,material);return material;
}

/** Marks lie on a real surface, with the same UVs in the world and the thumbnail. */
export function itemDecal(parent:THREE.Object3D,id:ItemId,w:number,h:number,x:number,y:number,z:number,face:'top'|'front'|'side'='top',mode:'light'|'dark'|'screen'='light'){
  const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),itemLabel(id,mode));o.position.set(x,y,z);if(face==='top')o.rotation.x=-Math.PI/2;else if(face==='side')o.rotation.y=Math.PI/2;parent.add(o);o.name='printed-'+id;return o;
}
