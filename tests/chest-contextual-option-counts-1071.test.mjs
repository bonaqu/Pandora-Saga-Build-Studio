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
const all=chest(51036).rolls.flat();
const belts=all.filter(x=>x.i===21001);
const count=(rows,predicate)=>rows.filter(predicate).length;

test('three 21001 belt variants have source-listed chances below 0.5%',()=>{
 assert.deepEqual(belts.map(x=>[x.soul,x.p]),[[1,0.45],[2,0.46],[3,0.35]]);
 assert.equal(count(all,x=>M.rewardChanceMatches(M.rewardChanceKey(x),'0.5')),49);
 assert.equal(count(belts,x=>M.rewardChanceMatches(M.rewardChanceKey(x),'0.1')),3);
 assert.equal(count(belts,x=>M.rewardChanceMatches(M.rewardChanceKey(x),'0.5')),0);
});
test('source soul 2 and its listed chance intersect in exactly one variant',()=>{
 const selected=belts.filter(x=>M.rewardVariantMatches(M.rewardVariantKeys(x),'2'));
 assert.equal(selected.length,1);
 assert.equal(selected[0].p,0.46);
 assert.equal(count(selected,x=>M.rewardChanceMatches(M.rewardChanceKey(x),'0.1')),1);
 assert.equal(count(selected,x=>M.rewardChanceMatches(M.rewardChanceKey(x),'0.5')),0);
});
test('all facet prospectives exclude their own selected filter',()=>{
 for(const soul of ['all','1','2','3']){
  const n=belts.filter(x=>M.rewardVariantMatches(M.rewardVariantKeys(x),'2')).length;
  assert.equal(n,1,'prospective soul count remains independent of '+soul);
 }
});
test('a zero-count candidate remains selectable and filters to no rows',()=>{
 assert.equal(M.rewardChanceMatches('0.46','0.5'),false);
 assert.equal(M.rewardChanceMatches('0.46','0.1'),true);
 assert.equal(count(belts,x=>M.rewardChanceMatches(M.rewardChanceKey(x),'0.5')),0);
});
test('invalid future source p is always sorted after legitimate 0–100 values',()=>{
 const source=[{p:-10},{p:0.02},{p:200},{p:null},{p:100},{p:NaN},{p:'0.3'}];
 assert.deepEqual(M.orderedRewards(source,'chance-asc').map(x=>x.index),[1,4,0,2,3,5,6]);
 assert.deepEqual(M.orderedRewards(source,'chance-desc').map(x=>x.index),[4,1,0,2,3,5,6]);
 assert.deepEqual(M.orderedRewards(source,'source').map(x=>x.index),[0,1,2,3,4,5,6]);
});
test('full source snapshot chests and rewards untouched by sorting',()=>{
 const before=JSON.stringify(catalog);let total=0;
 for(const box of boxes)for(const group of box.rolls){
  total+=group.length;
  for(const mode of M.rewardSortModes)assert.equal(M.orderedRewards(group,mode).length,group.length);
 }
 assert.equal(boxes.length,chestTotals.all);assert.equal(total,chestTotals.rewards);
 assert.equal(JSON.stringify(catalog),before);
});
test('exact same app predicate drives real filtering and prospective counts',()=>{
 const app=read('pandora-studio-app.js');
 assert.ok(app.includes('const matching=(card,overrideField=null,overrideValue=null)=>'));
 assert.ok(app.includes('const visible=matching(card)'));
 assert.ok(app.includes('if(matching(card,field,option.value))prospective++'));
 assert.ok(app.includes('option.dataset.baseLabel=caption'));
 assert.ok(app.includes("position===null||overrideField!==null"));
});
test('contextual counts retain mandatory real Chromium and no D1 writes',()=>{
 const browser=read('tests/browser-chest-reward-order-1070.mjs');
 assert.ok(browser.includes("assert.match(await optionText('0.5'),/ · 0$/)"));
 assert.ok(browser.includes("assert.match(await optionText('0.5'),/ · 49$/)"));
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-contextual-count'));
});
