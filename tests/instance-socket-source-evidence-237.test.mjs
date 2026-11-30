import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

const items=JSON.parse(read('data/os/items.json'));
const chests=JSON.parse(read('data/os/chests.json'));
const drops=JSON.parse(read('data/os/drops.json'));
const allBoxes=[...chests.boxes,...chests.npc];
const byBox=id=>allBoxes.find(box=>box.i===id);
const rewards=(boxId,itemId)=>byBox(boxId).rolls.flat().filter(row=>row.i===itemId);
const env={};
Function('window',read('pandora-studio-encyclopedia-data.js'))(env);
Function('window',read('pandora-studio-chest-presentation.js'))(env);
const idx=env.PandoraWikiData.build({chests,items,skills:{},souls:{},maps:{},
 monsters:{},drops,trades:{trades:[],npcs:{}},tables:{zoneDrops:[]},
 instances:[],meta:{}});
const view=env.PandoraStudioChestPresentation;

test('#237: source default remains independent of Iron Leggings +3 / Soul 2 chest reward',()=>{
 assert.equal(items['13041'].soulslot,1,'generic definition must remain 1');
 const rows=rewards(51016,13041);
 assert.equal(rows.length,1);
 assert.deepEqual(rows[0],{i:13041,n:1,plus:3,soul:2,p:100});
 const source=idx.sources(13041).find(row=>row.type==='chest'&&
  row.id==='51016'&&row.soul===2&&row.plus===3);
 assert.ok(source,'exact reward source metadata must remain navigable');
 assert.equal(view.rewardSourcePosition(source,byBox(51016).rolls),'1:0');
 assert.equal(view.rewardVariantSelection(rows[0]).soul,'2');
 assert.equal(view.rewardVariantSelection(rows[0]).plus,'3');
});

test('#237: Belt catalog default 0 does not erase source reward variants Soul 1/2/3',()=>{
 assert.equal(items['21001'].soulslot,0,'generic definition must remain 0');
 for(const id of [51004,51012]){
  const rows=rewards(id,21001);
  assert.equal(rows.length,1,'one guaranteed Belt reward in '+id);
  assert.equal(rows[0].soul,1);
  assert.equal(rows[0].p,100);
  const source=idx.sources(21001).find(row=>row.type==='chest'&&
   row.id===String(id)&&row.soul===1);
  assert.ok(source);
  assert.equal(view.rewardSourcePosition(source,byBox(id).rolls),'2:0');
 }
 const variants=rewards(51036,21001);
 assert.deepEqual(variants.map(row=>({soul:row.soul,p:row.p})),[
  {soul:1,p:0.45},{soul:2,p:0.46},{soul:3,p:0.35}
 ]);
 for(const row of variants){
  const source=idx.sources(21001).find(s=>s.type==='chest'&&
   s.id==='51036'&&s.soul===row.soul&&s.percent===row.p);
  assert.ok(source,'exact source chance and Soul variant must exist');
  assert.ok(view.rewardSourcePosition(source,byBox(51036).rolls));
 }
});

test('#237: drop slotAdd remains source metadata, not a catalog socket override',()=>{
 const source=drops['95050']?.d||[];
 const leggings=source.find(row=>row.i===13041);
 const belt=source.find(row=>row.i===21001);
 assert.deepEqual(leggings,{i:13041,p:1.4,lo:0,hi:2,slotAdd:3});
 assert.deepEqual(belt,{i:21001,p:0.4,lo:0,hi:0,slotAdd:3});
 assert.equal(items['13041'].soulslot,1);
 assert.equal(items['21001'].soulslot,0);
 // slotAdd is an original drop descriptor, not proof of final equipped sockets.
});

test('#237: read-only evidence review does not modify any catalog/reward/drop data',()=>{
 const before=JSON.stringify({items,chests,drops});
 for(const id of [13041,21001])
  idx.sources(id).filter(row=>row.type==='chest').forEach(row=>
   view.rewardSourcePosition(row,byBox(Number(row.id)).rolls));
 assert.equal(JSON.stringify({items,chests,drops}),before);
});
