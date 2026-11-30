import * as THREE from 'three';
import { itemSpecs,isPack,isHead,isShield,type ItemId } from '../raid/catalog.ts';
import { makeLootModel } from './lootModels.ts';

type Facing=readonly [number,number,number];
export type ItemPortrait={width:number;height:number;data:Uint8ClampedArray;bounds:readonly [number,number,number,number]};
export type PortraitOptions={size?:number;direction?:Facing;outline?:boolean};
const topItems=new Set<ItemId>(['service-card','manual','board','archive','optical-standard','spectral-master','sealed-waybill','field-swabs','tally-slip','crew-register','survey-plates','insurance-ledger','first-voyage-log','sealed-port-deed','deck-compass','crew-chronometer','luggage-brooch','gauge','seals','bearing-set','turbine','ceramic-impeller','navigation-divider']);
/** Framing is per silhouette, never a second illustration; flat goods are
 * looking down, upright kits are three-quarter, long objects run across slots. */
export function itemPortraitDirection(id:ItemId):Facing{
  if(id==='pistol'||id==='knife')return [1.0,3.0,.23];
  if(isShield(id)||id==='shield-cell')return [.24,2.6,1.0];
  if(isPack(id)||isHead(id)||['research-sample','brine-reference','pocket-radio','salt-crystals','signal-relay'].includes(id))return [.66,.95,1.75];
  if(topItems.has(id))return [.35,2.55,.95];
  return [.62,1.55,1.65];
}

type Ink={rgb:readonly number[];emissive:readonly number[];side:number;texture?:{data:Uint8Array|Uint8ClampedArray;width:number;height:number};flipY:boolean};
type Vertex={x:number;y:number;z:number;nx:number;ny:number;nz:number;u:number;v:number};
type Surface={vertices:Vertex[];index:THREE.BufferAttribute|null;ink:Ink};
const toRGB=(color:THREE.Color)=>color.clone().convertLinearToSRGB().toArray();
const inkCache=new WeakMap<THREE.Material,Ink>();
function pigment(material:THREE.Material):Ink{
  const cached=inkCache.get(material);if(cached)return cached;
  const m=material as THREE.MeshToonMaterial|THREE.MeshStandardMaterial;
  const image=m.map?.image as {data?:Uint8Array|Uint8ClampedArray;width?:number;height?:number}|undefined;
  const tex=image?.data&&image.width&&image.height?{data:image.data,width:image.width,height:image.height}:undefined;
  const value={rgb:toRGB(m.color??new THREE.Color(0xffffff)),emissive:toRGB(m.emissive??new THREE.Color(0)).map(c=>c*Math.min(m.emissiveIntensity??0,.6)*.14),side:m.side,texture:tex,flipY:!!m.map?.flipY};inkCache.set(material,value);return value;
}

/** Render actual Three.js triangles with opaque depth testing, the authored
 * albedo maps, soft cel bands and a restrained silhouette ink edge. Works on
 * desktop browsers and the test runner without a separate WebGL context. */
export function renderItemPortrait(id:ItemId,options:PortraitOptions={}):ItemPortrait{
  const size=options.size??224, data=new Uint8ClampedArray(size*size*4),depth=new Float32Array(size*size);depth.fill(-Infinity);
  const model=makeLootModel(id);model.updateMatrixWorld(true);
  const forward=new THREE.Vector3(...(options.direction??itemPortraitDirection(id))).normalize(),right=new THREE.Vector3(0,1,0).cross(forward).normalize();
  if(right.lengthSq()<1e-6)right.set(1,0,0);
  const up=new THREE.Vector3().crossVectors(forward,right).normalize();
  const key=forward.clone().multiplyScalar(.7).addScaledVector(up,1.1).addScaledVector(right,-.75).normalize();
  const fill=forward.clone().multiplyScalar(.2).addScaledVector(right,.9).addScaledVector(up,.25).normalize();
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,minZ=Infinity,maxZ=-Infinity;
  const surfaces:Surface[]=[],p=new THREE.Vector3(),n=new THREE.Vector3(),normalMatrix=new THREE.Matrix3();
  model.traverseVisible(o=>{
    if(!(o instanceof THREE.Mesh)||Array.isArray(o.material)||!o.geometry.hasAttribute('position'))return;
    const positions=o.geometry.getAttribute('position'),normals=o.geometry.getAttribute('normal'),uvs=o.geometry.getAttribute('uv');normalMatrix.getNormalMatrix(o.matrixWorld);
    const vertices:Vertex[]=[];
    for(let i=0;i<positions.count;i++){
      p.fromBufferAttribute(positions,i).applyMatrix4(o.matrixWorld);const x=p.dot(right),y=p.dot(up),z=p.dot(forward);
      minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
      if(normals)n.fromBufferAttribute(normals,i).applyNormalMatrix(normalMatrix);else n.copy(forward);
      vertices.push({x,y,z,nx:n.x,ny:n.y,nz:n.z,u:uvs?.getX(i)??0,v:uvs?.getY(i)??0});
    }
    surfaces.push({vertices,index:o.geometry.index,ink:pigment(o.material)});
  });
  const span=Math.max(maxX-minX,maxY-minY,1e-5),centerX=(minX+maxX)/2,centerY=(minY+maxY)/2,scale=size*.83/span;
  const quant=(v:number)=>v>.78?1.13:v>.42?1.02:v>.08?.88:v>-.32?.73:.62;
  for(const {vertices,index,ink} of surfaces){
    for(const v of vertices){v.x=(v.x-centerX)*scale+size*.5;v.y=(centerY-v.y)*scale+size*.5;}
    const count=index?.count??vertices.length,t=ink.texture;
    for(let i=0;i<count;i+=3){
      const a=vertices[index?index.getX(i):i],b=vertices[index?index.getX(i+1):i+1],c=vertices[index?index.getX(i+2):i+2];if(!a||!b||!c)continue;
      const den=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(Math.abs(den)<1e-6)continue;
      const facing=den<0?1:-1;if(ink.side===THREE.FrontSide&&facing<0||ink.side===THREE.BackSide&&facing>0)continue;
      const x0=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),x1=Math.min(size-1,Math.ceil(Math.max(a.x,b.x,c.x))),y0=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),y1=Math.min(size-1,Math.ceil(Math.max(a.y,b.y,c.y)));
      const du=(b.y-c.y)/den,dv=(c.y-a.y)/den;
      for(let y=y0;y<=y1;y++){
        let u=((b.y-c.y)*(x0+.5-c.x)+(c.x-b.x)*(y+.5-c.y))/den,v=((c.y-a.y)*(x0+.5-c.x)+(a.x-c.x)*(y+.5-c.y))/den;
        for(let x=x0;x<=x1;x++,u+=du,v+=dv){
          const w=1-u-v;if(u<-.0001||v<-.0001||w<-.0001)continue;
          const z=u*a.z+v*b.z+w*c.z,j=y*size+x;if(z<=depth[j])continue;
          let tr=1,tg=1,tb=1;
          if(t){const su=u*a.u+v*b.u+w*c.u,sv=u*a.v+v*b.v+w*c.v,tx=Math.floor((su-Math.floor(su))*t.width),ty=Math.floor(((ink.flipY?1-sv:sv)-Math.floor(ink.flipY?1-sv:sv))*t.height),ti=(ty*t.width+tx)*4;if(t.data[ti+3]<96)continue;tr=t.data[ti]/255;tg=t.data[ti+1]/255;tb=t.data[ti+2]/255;}
          let nx=(a.nx*u+b.nx*v+c.nx*w)*facing,ny=(a.ny*u+b.ny*v+c.ny*w)*facing,nz=(a.nz*u+b.nz*v+c.nz*w)*facing;
          const inv=1/Math.max(1e-5,Math.hypot(nx,ny,nz));nx*=inv;ny*=inv;nz*=inv;
          const lambert=nx*key.x+ny*key.y+nz*key.z,secondary=Math.max(0,nx*fill.x+ny*fill.y+nz*fill.z),edge=1-Math.abs(nx*forward.x+ny*forward.y+nz*forward.z);
          // Small cool bounce and rim prevent dark materials from disappearing
          // in an inventory cell. Texture values retain the real printed marks.
          const shade=quant(lambert)+.06*secondary,highlight=.068*Math.pow(Math.max(0,lambert),6)+.036*edge;
          depth[j]=z;const k=j*4;
          data[k]=255*(ink.rgb[0]*tr*shade+highlight+ink.emissive[0]);data[k+1]=255*(ink.rgb[1]*tg*(shade+.008)+highlight+ink.emissive[1]);data[k+2]=255*(ink.rgb[2]*tb*(shade+.035)+highlight+ink.emissive[2]);data[k+3]=255;
        }
      }
    }
  }
  const out=new Uint8ClampedArray(data),threshold=span*.025;
  if(options.outline!==false){
    const edgeWidth=Math.max(1,Math.round(size/136));
    for(let y=edgeWidth;y<size-edgeWidth;y++)for(let x=edgeWidth;x<size-edgeWidth;x++){
      const i=y*size+x,j=i*4;
      if(!data[j+3]){
        let attached=false;for(let dy=-edgeWidth;dy<=edgeWidth&&!attached;dy++)for(let dx=-edgeWidth;dx<=edgeWidth;dx++){if(dx*dx+dy*dy>edgeWidth*edgeWidth)continue;if(data[(i+dy*size+dx)*4+3]){attached=true;break;}}
        if(attached){out[j]=31;out[j+1]=48;out[j+2]=57;out[j+3]=235;}
      }else{
        const neighbors=[i-1,i+1,i-size,i+size];const outer=neighbors.some(n=>!data[n*4+3]);const crease=neighbors.some(n=>data[n*4+3]&&depth[i]-depth[n]>threshold);
        if(outer||crease){const k=outer?.87:.75;out[j]*=k;out[j+1]*=k;out[j+2]*=k;}
      }
    }
  }
  // Compute alpha bounds, used by the gallery and regression tests.
  let left=size,top=size,bottom=-1,rightEdge=-1;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(out[(y*size+x)*4+3]){left=Math.min(left,x);rightEdge=Math.max(rightEdge,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  return {width:size,height:size,data:out,bounds:[left,top,rightEdge,bottom]};
}

export const itemPortraitIds=Object.keys(itemSpecs) as ItemId[];
