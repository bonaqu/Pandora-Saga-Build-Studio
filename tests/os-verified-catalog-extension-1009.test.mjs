import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const host={};Function('window',readFileSync(new URL('../pandora-studio-encyclopedia-data.js',import.meta.url),'utf8'))(host);
const read=path=>JSON.parse(readFileSync(new URL('../data/os/'+path+'.json',import.meta.url),'utf8'));
const items=read('items'),skills=read('skills'),souls=read('souls'),meta=read('meta');
const newMaterials=[66001,66002,66003,66004,66005,66006,66007,66008,66009,66010];
const newCosmetics=[15911307,15912305,15913305,15914305,15915305,
 15918109,15918110,15918111,15918112,15918113];
const originalCount=1140;

test('the verified historical 20-item extension survives any later catalog growth',()=>{
 assert.ok(meta.counts.items>=1160,
  'Future verified catalog additions must not be rejected by an old exact count');
 assert.equal(Object.keys(items).length,meta.counts.items);
 assert.equal(meta.counts.skills,Object.keys(skills).length);
 assert.equal(meta.counts.souls,Object.keys(souls).length);
 assert.equal(new Set([...newMaterials,...newCosmetics]).size,20);
 for(const id of [...newMaterials,...newCosmetics]){
  const item=items[id];
  assert.ok(item,'Missing validated current item ID '+id);
  assert.equal(item.id,id);
 }
 assert.ok(Object.keys(items).length-newMaterials.length-newCosmetics.length>=originalCount,
  'The historical baseline is a lower bound, not a forever-pinned item count');
});

test('ten verified resources remain slotless, while four have valid source effects',()=>{
 const recoveryIds=new Set([66004,66005,66006,66010]);
 for(const id of newMaterials){
  const item=items[id];
  assert.equal(item.slot,null);
  assert.equal(item.kind,'UTENSIL');
  assert.equal(item.effects.length,recoveryIds.has(id)?1:0);
  assert.ok(Array.isArray(item.effects));
  assert.deepEqual(host.PandoraWikiData.utilityCategories(item,skills),[],
   'A fortress material is not a player HP/MP potion');
 }
});

test('ten new cosmetic items are source DECO records, not forged combat equipment',()=>{
 for(const id of newCosmetics){
  const item=items[id];
  assert.ok(item.kind.startsWith('DECO_'));
  assert.equal(item.level,1);
  assert.equal(item.effects.length,0);
  assert.equal(Object.keys(item.classes).length,28);
 }
});
