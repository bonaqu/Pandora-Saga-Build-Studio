import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-studio-chest-presentation.js'))(env);
Function('window',read('pandora-studio-encyclopedia-data.js'))(env);
const M=env.PandoraStudioChestPresentation;
const catalog=JSON.parse(read('data/os/chests.json'));
const plain=x=>JSON.parse(JSON.stringify(x));
const make=(value,soul=0)=>{
 const row={i:13041,n:1,p:100,plus:value,soul},rolls=[[row]];
 const index=env.PandoraWikiData.build({chests:{
  boxes:[{i:51016,rolls}],npc:[]},items:{
  13041:{name:'Iron Leggings'},51016:{name:'Chest'}}});
 const source=index.sources(13041).find(x=>x.type==='chest');
 return {row,rolls,source};
};
test('chest reward refinement source 0..10 is preserved across model, index and source link',()=>{
 const validated=read('pandora-studio-encyclopedia-catalog.js');
 assert.match(validated,/row\.plus<=10/);
 for(const grade of [0,1,3,7,9,10]){
  const v=make(grade);
  assert.equal(M.rewardVariantKeys(v.row).plus,String(grade));
  assert.equal(v.source.plus,grade);
  assert.equal(M.rewardVariantSelection(v.row).plus,String(grade));
  assert.equal(M.rewardSourcePosition(v.source,v.rolls),'1:0');
 }
});
test('overflow and malformed source refinements remain invalid and unlinked',()=>{
 for(const bad of [-1,11,12,20,21,100,2.5,'12',NaN,Infinity]){
  const v=make(bad);
  assert.equal(M.rewardVariantKeys(v.row).plus,'invalid');
  assert.equal(v.source.plus,null);
  assert.equal(M.rewardSourcePosition(v.source,v.rolls),null);
 }
});
test('source +0 and Soul 0 are distinct from omitted metadata',()=>{
 assert.deepEqual(plain(M.rewardVariantKeys({plus:0,soul:0})),
  {plus:'0',soul:'0'});
 assert.deepEqual(plain(M.rewardVariantKeys({})),
  {plus:'unspecified',soul:'unspecified'});
 const v=make(0,0);
 assert.equal(v.source.plus,0);assert.equal(v.source.soul,0);
});
test('two grade variants of same item keep independent original positions',()=>{
 const rolls=[[{i:13041,n:1,p:100,soul:0,plus:0},
  {i:13041,n:1,p:100,soul:0,plus:10}]];
 const idx=env.PandoraWikiData.build({chests:{
  boxes:[{i:51016,rolls}],npc:[]},
  items:{13041:{name:'Leggings'},51016:{name:'Chest'}}});
 const sources=idx.sources(13041).filter(x=>x.type==='chest');
 assert.deepEqual(sources.map(x=>x.plus),[0,10]);
 assert.deepEqual(sources.map(x=>M.rewardSourcePosition(x,rolls)),['1:0','1:1']);
 const facets=M.rewardVariantFacets(rolls);
 assert.equal(facets.plus['0'],1);assert.equal(facets.plus['10'],1);
 assert.equal(M.rewardVariantMatches(M.rewardVariantKeys(rolls[0][1]),'0','10'),true);
 assert.equal(M.rewardVariantMatches(M.rewardVariantKeys(rolls[0][0]),'0','10'),false);
});

test('valid source +10 groups independent Soul variants without merging their probabilities',()=>{
 const rows=[[{i:21001,n:1,soul:1,plus:10,p:0.45},
  {i:21001,n:1,soul:2,plus:10,p:0.46},
  {i:21001,n:1,soul:3,plus:3,p:0.35}]];
 const groups=M.rewardSocketGroups(rows);
 assert.equal(groups.length,1);
 assert.deepEqual(plain(groups[0].entries),[
  {position:'1:0',slots:1,percent:0.45},
  {position:'1:1',slots:2,percent:0.46}
 ]);
 assert.equal(rows[0][2].plus,3,'different source refinement stays independent');
});
test('source grade 11 and malformed metadata cannot join a Soul variant group',()=>{
 const rows=[[{i:21001,n:1,soul:1,plus:11,p:0.45},
  {i:21001,n:1,soul:2,plus:11,p:0.46}]];
 assert.equal(M.rewardSocketGroups(rows).length,0);
});

test('exact source position fails if original grade changes after index build',()=>{
 const v=make(10);v.rolls[0][0].plus=9;
 assert.equal(M.rewardSourcePosition(v.source,v.rolls),null);
});
test('all current chest reward rows stay source-referenced without mutation',()=>{
 const original=JSON.stringify(catalog);
 const boxes=[...catalog.boxes,...catalog.npc];
 assert.equal(boxes.length,chestTotals.all);
 let count=0;
 for(const chest of boxes){
  const idx=env.PandoraWikiData.build({chests:{
   boxes:[chest],npc:[]},items:{[chest.i]:{name:'Chest'}}});
  for(const [rollIndex,group] of chest.rolls.entries())
   for(const [rewardIndex,row] of group.entries()){
    count++;
    if(row.i==null)continue;
    const source=idx.sources(row.i).find(x=>x.type==='chest'&&
     x.roll===rollIndex+1&&x.rewardIndex===rewardIndex);
    assert.ok(source,'missing '+chest.i+':'+rollIndex+':'+rewardIndex);
    assert.equal(M.rewardSourcePosition(source,chest.rolls),
     (rollIndex+1)+':'+rewardIndex);
   }
 }
 assert.equal(count,chestTotals.rewards);
 assert.equal(JSON.stringify(catalog),original);
});
test('UI explicitly displays verified zero/10 without touching Hero Book gameplay',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/Number\.isSafeInteger\(row\.plus\)&&row\.plus>=0&&row\.plus<=10/);
 assert.match(app,/Number\.isSafeInteger\(row\.soul\)&&row\.soul>=0&&row\.soul<=3/);
 assert.match(app,/data-reward-plus':variant\.plus/);
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-variant'));
});
test('real Chromium source-boundary scenario is present in chest acceptance',()=>{
 const browser=read('tests/browser-chest-reward.mjs');
 assert.match(browser,/sourceMax\.plus,'10'/);
 assert.match(browser,/sourceMax\.explicitZero,'0'/);
 assert.match(browser,/sourceMax\.position,'1:0'/);
});
