import {itemSpecs,tagLabels,qualityLabels,type ItemId} from '../src/raid/catalog.ts';
import {itemPortraitDirection,itemPortraitIds,renderItemPortrait} from '../src/presentation/itemPortraits.ts';
import {itemIcon} from '../src/ui/itemArt.ts';

const get=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const catalog=get('catalog'),search=get<HTMLInputElement>('search'),filter=get<HTMLSelectElement>('filter'),model=get<HTMLCanvasElement>('model'),ctx=model.getContext('2d')!;
const buttons=new Map<ItemId,HTMLButtonElement>();let selected:ItemId='medkit',yaw=0,pitch=0,frame=0,drag=false;
for(const [tag,label] of Object.entries(tagLabels)){const o=document.createElement('option');o.value=tag;o.textContent=label;filter.append(o);}
function angle(direction:readonly [number,number,number]){const [x,y,z]=direction;yaw=Math.atan2(x,z);pitch=Math.atan2(y,Math.hypot(x,z));}
function draw(){frame=0;const direction=[Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw)] as const;const sprite=renderItemPortrait(selected,{size:model.width,direction,outline:false});const data=ctx.createImageData(sprite.width,sprite.height);data.data.set(sprite.data);ctx.putImageData(data,0,0);}
function update(){if(!frame)frame=requestAnimationFrame(draw);}
function select(id:ItemId){selected=id;const s=itemSpecs[id];get('name').textContent=s.name;get('meta').textContent=`${tagLabels[s.tag]} / ${qualityLabels[s.rank]} / ${s.w} × ${s.h} 格`;const slot=get('slot');slot.style.setProperty('--rank',s.color);slot.replaceChildren(itemIcon(id));for(const [key,b] of buttons)b.classList.toggle('active',key===id);angle(itemPortraitDirection(id));update();}
function apply(){let n=0;const query=search.value.trim().toLowerCase();for(const [id,b] of buttons){const s=itemSpecs[id];const visible=(filter.value==='all'||filter.value===s.tag)&&(!query||s.name.toLowerCase().includes(query)||id.includes(query));b.style.display=visible?'':'none';if(visible)n++;}get('count').textContent=`${n} / ${itemPortraitIds.length} 件物品`;}
search.oninput=filter.onchange=apply;
get('default-view').onclick=()=>{angle(itemPortraitDirection(selected));update();};get('back-view').onclick=()=>{angle(itemPortraitDirection(selected));yaw+=Math.PI;update();};get('top-view').onclick=()=>{pitch=Math.PI/2-.015;update();};
model.onpointerdown=e=>{drag=true;model.setPointerCapture(e.pointerId);};model.onpointerup=model.onpointercancel=()=>{drag=false;};model.onpointermove=e=>{if(!drag)return;yaw-=e.movementX*.012;pitch=Math.max(-1.49,Math.min(1.49,pitch+e.movementY*.012));update();};
select(selected);
let next=0;function addBatch(){for(let i=0;i<6&&next<itemPortraitIds.length;i++,next++){const id=itemPortraitIds[next],s=itemSpecs[id],b=document.createElement('button');b.className='entry'+(id===selected?' active':'');b.style.setProperty('--rank',s.color);const label=document.createElement('span');label.textContent=s.name;b.append(itemIcon(id),label);b.onclick=()=>select(id);b.title=s.name;catalog.append(b);buttons.set(id,b);}apply();if(next<itemPortraitIds.length)requestAnimationFrame(addBatch);}
requestAnimationFrame(addBatch);
