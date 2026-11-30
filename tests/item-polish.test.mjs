import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {itemSpecs} from '../src/raid/catalog.ts';
import {makeLootModel} from '../src/presentation/lootModels.ts';
import {itemPortraitIds,renderItemPortrait} from '../src/presentation/itemPortraits.ts';

test('every catalog item has a unique, framed real-mesh portrait and textured ground model',()=>{
  assert.deepEqual(itemPortraitIds,Object.keys(itemSpecs));
  const unique=new Set();
  for(const id of itemPortraitIds){
    const model=makeLootModel(id),box=new THREE.Box3().setFromObject(model);
    assert.ok(Math.abs(box.min.y)<.0001,`${id}: grounding`);
    let textures=0;
    model.traverseVisible(o=>{if(o.isMesh&&o.material.map?.image?.data)textures++;});
    assert.ok(textures>0,`${id}: material detail`);
    const sprite=renderItemPortrait(id,{size:112}),[l,t,r,b]=sprite.bounds;
    assert.ok(l>0&&t>0&&r<111&&b<111&&r>l&&b>t,`${id}: alpha frame`);
    let filled=0;for(let i=3;i<sprite.data.length;i+=4)if(sprite.data[i]>200)filled++;
    assert.ok(filled>350&&filled<10000,`${id}: visible silhouette (${filled})`);
    const key=createHash('sha256').update(sprite.data).digest('hex');
    assert.ok(!unique.has(key),`${id}: distinct portrait`);unique.add(key);
  }
});

test('asset portraits are reproducible, and alternate views are drawn from actual geometry',()=>{
  for(const id of ['pistol','knife','shield-white','shield-green','shield-blue','shield-purple','shield-red','head-survey','head-scout','medkit','film-camera','alpine','research-sample']){
    const options={size:128};const a=renderItemPortrait(id,options),b=renderItemPortrait(id,options);
    const back=renderItemPortrait(id,{...options,direction:[-.6,.65,-1.7]});
    assert.deepEqual(a.data,b.data,id);assert.notDeepEqual(a.data,back.data,id);
  }
});
