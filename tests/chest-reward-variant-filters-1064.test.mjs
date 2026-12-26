import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const host={};
Function('window',read('pandora-studio-chest-presentation.js'))(host);
const view=host.PandoraStudioChestPresentation;
const data=JSON.parse(read('data/os/chests.json'));
const boxes=[...data.boxes,...data.npc],get=id=>boxes.find(x=>x.i===id);
const plain=v=>JSON.parse(JSON.stringify(v));

test('all chest definitions retain their independent reward rows',()=>{
 assert.equal(boxes.length,chestTotals.all);
 assert.equal(boxes.reduce((n,x)=>n+x.rolls.flat().length,0),chestTotals.rewards);
});
test('omitted and explicit zero reward metadata never coincide',()=>{
 assert.deepEqual(plain(view.rewardVariantKeys({})),
  {soul:'unspecified',plus:'unspecified'});
 assert.deepEqual(plain(view.rewardVariantKeys({soul:0,plus:0})),
  {soul:'0',plus:'0'});
 assert.deepEqual(plain(view.rewardVariantKeys({soul:3,plus:10})),
  {soul:'3',plus:'10'});
});
test('invalid Souls are not a known source count',()=>{
 for(const bad of ['2',-1,2.1,NaN,Infinity,4])
  assert.equal(view.rewardVariantKeys({soul:bad}).soul,'invalid');
});
test('invalid refinements are not a valid source plus',()=>{
 for(const bad of ['3',-1,0.5,NaN,Infinity,21])
  assert.equal(view.rewardVariantKeys({plus:bad}).plus,'invalid');
});
test('140 reward records of chest 51036 carry 123 known Soul variants',()=>{
 const box=get(51036),before=JSON.stringify(box);
 const facet=view.rewardVariantFacets(box.rolls);
 assert.equal(facet.total,140);assert.equal(facet.soul.unspecified,17);
 assert.equal(Object.entries(facet.soul).reduce((n,[v,count])=>
  v==='unspecified'?n:n+count,0),123);
 assert.ok([1,2,3].every(n=>facet.soul[n]>0));
 assert.equal(JSON.stringify(box),before);
});
test('belt ID 21001 retains three separate item variant entries',()=>{
 const belt=get(51036).rolls.flat().filter(x=>x.i===21001);
 assert.deepEqual(belt.map(x=>view.rewardVariantKeys(x).soul).sort(),
  ['1','2','3']);
});
test('plus +3 at 51016 is a single explicit refinement reward',()=>{
 const box=get(51016),facet=view.rewardVariantFacets(box.rolls);
 assert.equal(facet.plus['3'],1);
 assert.equal(facet.plus.unspecified,facet.total-1);
});
test('metadata filters support intersection without guessing probabilities',()=>{
 const x=view.rewardVariantKeys({soul:2,plus:3});
 assert.equal(view.rewardVariantMatches(x,'2','3'),true);
 assert.equal(view.rewardVariantMatches(x,'1','3'),false);
 assert.equal(view.rewardVariantMatches(x,'2','unspecified'),false);
 assert.equal(view.rewardVariantMatches(x,'all','all'),true);
});
test('unknown or corrupt source does not become an omitted source',()=>{
 const facet=view.rewardVariantFacets([[{soul:4,plus:21},
  {soul:null,plus:null},{soul:1,plus:2}]]);
 assert.equal(facet.total,3);assert.equal(facet.soul.unspecified,1);
 assert.equal(facet.plus.unspecified,1);assert.equal(facet.soul['1'],1);
});
test('all filtered counts are exact and source arrays remain untouched',()=>{
 const box=get(51036),before=JSON.stringify(box.rolls);
 const counts=view.rewardVariantFacets(box.rolls).soul;
 for(const n of ['1','2','3','unspecified']){
  const rows=box.rolls.flat().filter(row=>
   view.rewardVariantMatches(view.rewardVariantKeys(row),n,'all'));
  assert.equal(rows.length,counts[n]);
 }
 assert.equal(JSON.stringify(box.rolls),before);
});
test('UI uses the same facet model in the live reward card loop',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-wiki-polish.css');
 assert.match(app,/'data-reward-soul':variant.soul,'data-reward-plus':variant.plus/);
 assert.match(app,/rewardVariantMatches\(/);
 assert.doesNotMatch(app,/variantSelector\('soul','filterRewardSoul'\)/);
 assert.match(app,/variantSelector\('plus','filterRewardPlus'\)/);
 assert.match(css,/\.wiki-chest-variant-select:focus-visible/);
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-variant'));
});
