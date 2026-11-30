import type { ItemId } from '../contracts/demo.ts';
import { itemSpecs } from '../raid/catalog.ts';
import { itemPortraitIds,renderItemPortrait } from '../presentation/itemPortraits.ts';

const cache=new Map<ItemId,HTMLCanvasElement>();
function portrait(id:ItemId){
  let canvas=cache.get(id);
  if(!canvas){
    const sprite=renderItemPortrait(id);
    const full=document.createElement('canvas');full.width=sprite.width;full.height=sprite.height;
    const ctx=full.getContext('2d')!,image=ctx.createImageData(sprite.width,sprite.height);
    image.data.set(sprite.data);ctx.putImageData(image,0,0);
    const [left,top,right,bottom]=sprite.bounds,pad=9,w=right-left+1+pad*2,h=bottom-top+1+pad*2;
    const spec=itemSpecs[id],turn=(spec.w>spec.h&&h>w*1.18)||(spec.h>spec.w&&w>h*1.18);
    canvas=document.createElement('canvas');canvas.width=turn?h:w;canvas.height=turn?w:h;
    const cropped=canvas.getContext('2d')!;
    if(turn){cropped.translate(h,0);cropped.rotate(Math.PI/2);}
    cropped.drawImage(full,-left+pad,-top+pad);cache.set(id,canvas);
  }
  return canvas;
}

/** All UI surfaces (including the small receipt) use the same model portrait.
 * The first request is synchronous, so even the earliest lobby cards never
 * show an older hand-drawn fallback. */
export function itemIcon(id:ItemId,rotated=false){
  const source=portrait(id),canvas=document.createElement('canvas');
  canvas.className='item-icon';canvas.width=rotated?source.height:source.width;canvas.height=rotated?source.width:source.height;
  canvas.setAttribute('aria-hidden','true');canvas.dataset.item=id;
  const ctx=canvas.getContext('2d')!;
  if(rotated){ctx.translate(canvas.width,0);ctx.rotate(Math.PI/2);}
  ctx.drawImage(source,0,0);
  return canvas;
}

export async function prepareItemIcons(progress?:(completed:number,total:number)=>Promise<void>){
  const ids=itemPortraitIds;
  for(let i=0;i<ids.length;i++){
    portrait(ids[i]);
    if(progress&&((i+1)%4===0||i+1===ids.length))await progress(i+1,ids.length);
  }
}
