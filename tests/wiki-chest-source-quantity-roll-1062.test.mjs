import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const chestSource=JSON.parse(read('data/os/chests.json'));
const items=JSON.parse(read('data/os/items.json'));
const host={};
Function('window',read('pandora-studio-encyclopedia-data.js'))(host);
const build=chests=>host.PandoraWikiData.build({chests,items});
const index=build(chestSource);
const from=(item,chest,idx=index)=>idx.sources(item).filter(row=>
 row.type==='chest'&&row.id===String(chest));
test('chest 80106 has four distinct crystal piece quantities and odds',()=>{
 const rows=from(80107,80106);
 assert.equal(rows.length,4);
 assert.deepEqual(rows.map(x=>[x.quantity,x.percent,x.roll]),[
  [20,5.88,1],[10,11.76,1],[5,23.53,1],[3,58.82,1]
 ]);
});
test('a same-name item variant never inherits the quantity of another reward',()=>{
 const byCount=new Map(from(80107,80106).map(row=>[row.quantity,row.percent]));
 assert.equal(byCount.size,4);
 assert.equal(byCount.get(20),5.88);
 assert.equal(byCount.get(3),58.82);
});
test('five independent rolls in 51004 retain exact roll indices',()=>{
 const rows=chestSource.boxes.find(x=>x.i===51004).rolls;
 assert.equal(rows.length,5);
 const belt=from(21001,51004);
 assert.equal(belt.length,1);
 assert.equal(belt[0].roll,2);
 assert.equal(belt[0].quantity,1);
});
test('individual Soul variants remain independent of quantity and roll',()=>{
 const rows=from(21001,51036);
 assert.deepEqual(rows.map(x=>[x.soul,x.quantity,x.roll]).sort((a,b)=>a[0]-b[0]),[
  [1,1,1],[2,1,1],[3,1,1]
 ]);
 assert.equal(items[21001].soulslot,0);
});
test('all current chest item-reward records remain traceable',()=>{
 let scanned=0;
 for(const chest of [...chestSource.boxes,...chestSource.npc])
  for(const [rollIndex,group] of chest.rolls.entries())
   for(const reward of group){
    if(reward.i==null)continue;
    scanned++;
    assert.ok(from(reward.i,chest.i).some(row=>
     row.roll===rollIndex+1&&row.quantity===reward.n&&
     row.percent===(typeof reward.p==='number'?reward.p:null)&&
     row.soul===(Number.isSafeInteger(reward.soul)&&reward.soul>=0&&reward.soul<=3?reward.soul:null)),
     'Lost source record '+chest.i+':'+rollIndex+':'+reward.i);
   }
 assert.equal(scanned,chestTotals.itemRewards);
});
test('explicit malformed quantity is not silently converted to a source number',()=>{
 const changed=structuredClone(chestSource),box=changed.boxes.find(x=>x.i===80106);
 const reward=box.rolls[0].find(x=>x.i===80107&&x.n===20);
 for(const invalid of ['20',0,-2,2.4,1e9,null]){
  reward.n=invalid;
  const altered=build(changed);
  const variant=from(80107,80106,altered).find(x=>x.percent===5.88);
  assert.equal(variant.quantity,null,String(invalid));
 }
 assert.equal(from(80107,80106).find(x=>x.percent===5.88).quantity,20);
});
test('omitted quantity defaults to one without turning null into one',()=>{
 const changed=structuredClone(chestSource),box=changed.boxes.find(x=>x.i===80106);
 const reward=box.rolls[0].find(x=>x.i===80107&&x.n===20);
 delete reward.n;
 assert.equal(from(80107,80106,build(changed)).find(x=>x.percent===5.88).quantity,1);
 reward.n=null;
 assert.equal(from(80107,80106,build(changed)).find(x=>x.percent===5.88).quantity,null);
});
test('item evidence is read-only and does not change item base Soul slots',()=>{
 const raw=JSON.stringify(chestSource);
 for(const id of [80107,21001,13041])index.sources(id);
 assert.equal(JSON.stringify(chestSource),raw);
 assert.equal(items[13041].soulslot,1);
 assert.equal(items[21001].soulslot,0);
});
test('Wiki uses existing owner RU/EN group-roll labels rather than hardcoding',()=>{
 const app=read('pandora-studio-app.js');
 const start=app.indexOf('const sourceEntry=(row,itemId)=>{');
 const end=app.indexOf('const linkFlow=',start);
 const source=app.slice(start,end);
 assert.ok(start>0&&end>start);
 assert.match(source,/chestSource\.rolls\.length>1/);
 assert.match(source,/'groupRollPrefix','text',String\(row\.roll\)/);
 assert.match(source,/wiki-source-quantity/);
 assert.match(source,/Number\.isSafeInteger\(row\.quantity\)/);
 assert.match(source,/text:'×'\+row\.quantity/);
 assert.ok(app.includes('["groupRollPrefix","Розыгрыш ","Roll "]'));
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-source-quantity'));
});
test('one-reward chest does not invent an extra roll, or show quantity ×1',()=>{
 assert.equal(chestSource.boxes.find(x=>x.i===80106).rolls.length,1);
 assert.ok(from(21001,51004).every(x=>x.quantity===1));
 assert.equal(from(13041,51016)[0].quantity,1);
});
