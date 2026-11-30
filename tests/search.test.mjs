import assert from 'node:assert/strict';
import test from 'node:test';
import { createRaid } from '../src/raid/raid.ts';
import { findInteraction } from '../src/player/controller.ts';
import { nearbyLoot } from '../src/player/nearbyLoot.ts';

test('nearby loot includes reachable items in the aimed pile and excludes walls, floors, and taken items',()=>{
  const item=(id,position)=>({id,position,kind:'loose',item:'medkit',quantity:1,label:id});
  const anchor=item('aim',[0,0,1]), neighbor=item('near',[-.5,0,1]);
  const group=[anchor,neighbor,item('wall',[1,0,1]),item('upstairs',[0,1,1]),item('far',[0,0,-2]),item('taken',[0,0,1])];
  const world={blockedDistance:(_,direction)=>direction[0]>.3?.5:null};
  assert.deepEqual(nearbyLoot(world,group,new Set(['taken']),[0,1.65,0],anchor),[anchor,neighbor]);
});
const map={spawnPoints:[{id:'a',position:[0,0,0],yaw:0}],exits:[],interactions:[{id:'duty-card',label:'duty-card',kind:'loot',item:'service-card',quantity:3,position:[1,1,0]}]};
test('container search reveals one item at a time, resumes, and a rejected transfer preserves the item',()=>{
 const raid=createRaid('a',42,map), same=createRaid('b',42,map);
 assert.deepEqual(raid.containers.get('duty-card'),same.containers.get('duty-card'));
 const source=raid.containers.get('duty-card');
 assert.ok(source.entries.length>=3);
 assert.equal(raid.takeContainerItem('duty-card',source.entries[0].id),false);
 assert.equal(raid.interact('duty-card'),undefined);
 raid.searchContainer('duty-card',.4);
 assert.equal(source.entries.filter(e=>e.revealed).length,0);
 const progress=source.entries[0].progress;
 assert.equal(raid.containers.get('duty-card').entries[0].progress,progress);
 raid.searchContainer('duty-card',source.entries[0].duration-progress+.1);
 assert.equal(source.entries.filter(e=>e.revealed).length,1);
 const entry=source.entries[0];
 assert.equal(raid.takeContainerItem('duty-card',entry.id,{x:6,y:0,rotated:false}),false);
 assert.ok(source.entries.includes(entry));
 assert.equal(raid.takeContainerItem('duty-card',entry.id,{section:'right',x:0,y:0,rotated:true}),true);
 assert.equal(raid.backpack.entries.find(e=>e.item==='service-card').rotated,true);
 assert.equal(raid.takeContainerItem('duty-card',entry.id),false);
 raid.searchContainer('duty-card',20);
 while(raid.backpack.add('salvage',1)) {}
 const remaining=source.entries[0];
 const before=structuredClone(source.entries);
 assert.equal(raid.takeContainerItem('duty-card',remaining.id,{x:0,y:0,rotated:false}),false);
 assert.deepEqual(source.entries,before);
});

test('a cleared case can be aimed at and used for storage without rolling its loot again',()=>{
  const raid=createRaid('empty',42,map), id='duty-card', source=raid.containers.get(id);
  raid.searchContainer(id,100);
  for(const entry of [...source.entries])assert.ok(raid.takeContainerItem(id,entry.id));
  assert.ok(raid.consumed.has(id));
  const target=findInteraction({blockedDistance:()=>null},raid.targets,raid.consumed,[1,1,2],[0,0,-1]);
  assert.equal(target?.id,id);
  assert.equal(raid.searchContainer(id,100),0);
  assert.deepEqual(source.entries,[]);
  const stored=raid.backpack.entries.find(entry=>entry.item==='service-card');
  assert.ok(raid.putContainerItem(id,stored.id));
  assert.equal(source.entries.length,1);
  assert.equal(source.entries[0].item,'service-card');
  assert.equal(raid.searchContainer(id,100),0);
});
