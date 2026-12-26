import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-studio-chest-presentation.js'))(env);
const M=env.PandoraStudioChestPresentation;
const catalog=JSON.parse(read('data/os/chests.json'));
const boxes=[...catalog.boxes,...catalog.npc];
const chest=id=>boxes.find(x=>x.i===id);
const indices=rows=>rows.map(x=>x.index);
const chanceValues=rows=>rows.filter(x=>typeof x.row.p==='number'&&Number.isFinite(x.row.p)).map(x=>x.row.p);
const ascending=values=>values.every((x,i)=>i===0||values[i-1]<=x);
const descending=values=>values.every((x,i)=>i===0||values[i-1]>=x);

test('current Ancient King 51036 can sort 140 variants from rare to common',()=>{
 const source=chest(51036).rolls[0],before=JSON.stringify(source);
 const rare=M.orderedRewards(source,'chance-asc');
 assert.equal(rare.length,140);
 assert.equal(rare[0].row.p,0.02);
 assert.ok(ascending(chanceValues(rare)));
 assert.equal(JSON.stringify(source),before);
});

test('default matches previous chance-desc order and is stable for ties',()=>{
 const source=chest(51036).rolls[0];
 const normal=M.orderedRewards(source),explicit=M.orderedRewards(source,'chance-desc');
 assert.deepEqual(normal,explicit);
 assert.equal(normal[0].row.p,19.79);
 assert.ok(descending(chanceValues(normal)));
 const tied=M.orderedRewards([{p:3,i:1},{p:5,i:2},{p:5,i:3},{p:3,i:4}], 'chance-desc');
 assert.deepEqual(indices(tied),[1,2,0,3]);
});

test('source mode retains source order and original reward indices',()=>{
 const source=chest(51036).rolls[0],result=M.orderedRewards(source,'source');
 assert.deepEqual(indices(result),source.map((_,i)=>i));
 assert.notDeepEqual(indices(result),indices(M.orderedRewards(source)));
 assert.deepEqual(M.rewardSortModes,['chance-desc','chance-asc','source']);
});

test('unknown, missing and invalid chance stay at the end in both directions',()=>{
 const data=[{p:null},{p:5},{},{p:0},{p:5},{p:NaN},{p:'2'},{p:1}];
 assert.deepEqual(indices(M.orderedRewards(data,'chance-asc')),[3,7,1,4,0,2,5,6]);
 assert.deepEqual(indices(M.orderedRewards(data,'chance-desc')),[1,4,7,3,0,2,5,6]);
 assert.deepEqual(indices(M.orderedRewards(data,'source')),[0,1,2,3,4,5,6,7]);
 assert.deepEqual(indices(M.orderedRewards(data,'unknown')),[1,4,7,3,0,2,5,6]);
});

test('all source chests preserve rows, group membership and record bytes',()=>{
 const before=JSON.stringify(catalog);
 let total=0;
 for(const box of boxes){
  for(const group of box.rolls){
   total+=group.length;
   for(const mode of M.rewardSortModes){
    const order=M.orderedRewards(group,mode);
    assert.deepEqual([...indices(order)].sort((a,b)=>a-b),group.map((_,i)=>i));
    for(const entry of order)assert.equal(entry.row,group[entry.index]);
   }
  }
 }
 assert.equal(boxes.length,chestTotals.all);assert.equal(total,chestTotals.rewards);
 assert.equal(JSON.stringify(catalog),before);
});

test('sort ordering is independent of the source reward filtering semantics',()=>{
 const source=chest(51036).rolls[0];
 const original=source.filter(x=>x.i===21001&&x.soul===2);
 assert.equal(original.length,1);assert.equal(original[0].p,0.46);
 for(const mode of M.rewardSortModes){
  const shown=M.orderedRewards(source,mode).filter(x=>
   M.rewardChanceMatches(M.rewardChanceKey(x.row),'0.1')&&
   M.rewardVariantMatches(M.rewardVariantKeys(x.row),'2','all')&&x.row.i===21001);
  assert.equal(shown.length,1);
  assert.equal(shown[0].row,original[0]);
 }
});

test('player sorting is an in-place card reorder with stable source links',()=>{
 const app=read('pandora-studio-app.js');
 assert.ok(app.includes("sortingGroups.push({index:i,entries:group,options})"));
 assert.ok(app.includes("original.get(String(index+1)+':'+reward.index)"));
 assert.ok(app.includes('if(card)options.append(card)'));
 assert.ok(app.includes("adminEditing&&adminToken?'chance-desc'"));
 assert.ok(app.includes("sort:wikiChestRewardFilter.sort||'chance-desc'"));
 assert.ok(app.includes("...(sortSelector?[sortSelector]:[])"));
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-sort-select'));
});

test('full Chromium sorting scenario remains part of mandatory suite',()=>{
 const testRunner=read('tests/browser-smoke.mjs');
 assert.ok(testRunner.includes("['chest-reward-order-1070',runChestRewardOrder1070Smoke]"));
 assert.ok(testRunner.includes("import {runChestRewardOrder1070Smoke}"));
});
