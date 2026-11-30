import * as THREE from 'three';

const size=32;
const pixels=new Uint8Array(size*size*4);
for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const distance=Math.hypot((x+.5)/size*2-1,(y+.5)/size*2-1);
  const alpha=Math.round((1-THREE.MathUtils.smoothstep(distance,.30,.98))*255);
  pixels.set([alpha,alpha,alpha,255],(y*size+x)*4);
}
const alphaMap=new THREE.DataTexture(pixels,size,size);
alphaMap.magFilter=THREE.LinearFilter;
alphaMap.minFilter=THREE.LinearFilter;
alphaMap.needsUpdate=true;
const material=new THREE.MeshBasicMaterial({color:0x242c36,alphaMap,opacity:.28,transparent:true,depthWrite:false});
const plane=new THREE.PlaneGeometry();
plane.rotateX(-Math.PI/2);

export function contactShade(root:THREE.Object3D,x:number,y:number,z:number,w:number,d:number) {
  const object=new THREE.Mesh(plane,material);
  object.position.set(x,y,z);
  object.scale.set(w,1,d);
  root.add(object);
}
