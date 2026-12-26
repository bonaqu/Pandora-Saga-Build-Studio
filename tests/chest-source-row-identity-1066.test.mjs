import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};
Function('window',read('pandora-studio-encyclopedia-data.js'))(env);
Function('window',read('pandora-studio-chest-presentation.js'))(env);
const api=env.PandoraStudioChestPresentation;
const boxes=JSON.parse(read('data/os/chests.json'));
const all=[...boxes.boxes,...boxes.npc];
const byId=id=>all.find(box=>box.i===id);
const clone=row=>JSON.parse(JSON.stringify(row));
const indexFor=chest=>env.PandoraWikiData.build({
 chests:{boxes:[chest],npc:[]},
 items:{[chest.i]:{name:'Chest'}},skills:{},souls:{},maps:{},
 monsters:{},drops:{},trades:{trades:[],npcs:{}},
 tables:{zoneDrops:[]},instances:[],meta:{}
});
const rows=(chest,itemId)=>indexFor(chest).sources(itemId).filter(x=>x.type==='chest'&&x.id===String(chest.i));
test('four source crystal quantities map to four distinct original positions',()=>{
 const chest=byId(80106),source=rows(chest,80107);
 assert.deepEqual(source.map(x=>x.quantity),[20,10,5,3]);
 assert.deepEqual(source.map(x=>x.rewardIndex),[0,1,2,3]);
 assert.deepEqual(source.map(x=>api.rewardSourcePosition(x,chest.rolls)),
  ['1:0','1:1','1:2','1:3']);
});
test('fifteen differently sized crystal rewards never collapse to one row',()=>{
 const chest=byId(51060),source=rows(chest,80100);
 assert.equal(source.length,15);
 assert.equal(new Set(source.map(x=>api.rewardSourcePosition(x,chest.rolls))).size,15);
});
test('item 80122 has three independently selectable reward quantities',()=>{
 const chest=byId(52010),source=rows(chest,80122);
 assert.deepEqual(source.map(x=>x.quantity),[1,2,3]);
 assert.deepEqual(source.map(x=>api.rewardSourcePosition(x,chest.rolls)),
  ['1:18','1:19','1:20']);
});
test('Soul 1, 2 and 3 belt variants still select exact item positions',()=>{
 const chest=byId(51036),source=rows(chest,21001);
 assert.deepEqual(source.map(x=>x.soul),[1,2,3]);
 assert.equal(new Set(source.map(x=>api.rewardSourcePosition(x,chest.rolls))).size,3);
});
test('original roll group ordinal remains valid across independent groups',()=>{
 const chest=byId(51004),source=rows(chest,21001);
 assert.equal(source.length,1);
 assert.equal(source[0].roll,2);
 assert.equal(api.rewardSourcePosition(source[0],chest.rolls),'2:0');
});
test('missing, fractional, negative or mismatched indices fail closed',()=>{
 const chest=byId(80106),source=rows(chest,80107)[0];
 for(const invalid of [undefined,null,-1,1.5,'0',Infinity]){
  assert.equal(api.rewardSourcePosition({...source,rewardIndex:invalid},chest.rolls),null);
 }
 for(const invalid of [undefined,null,0,-1,1.5,'1',Infinity]){
  assert.equal(api.rewardSourcePosition({...source,roll:invalid},chest.rolls),null);
 }
 assert.equal(api.rewardSourcePosition({...source,rewardIndex:999},chest.rolls),null);
});
test('source row identity rejects changed item, quantity, chance and Soul metadata',()=>{
 const chest=byId(51036),source=rows(chest,21001)[1];
 for(const field of ['i','n','p','soul','plus']){
  const altered=clone(chest.rolls);
  altered[0][source.rewardIndex][field]=field==='i'?21002:
   field==='p'?42:field==='n'?3:1;
  assert.equal(api.rewardSourcePosition(source,altered),null,field);
 }
});
test('all source item positions reproduce their canonical record, read only',()=>{
 const before=JSON.stringify(boxes);
 let checked=0;
 for(const chest of all){
  const idx=indexFor(chest);
  for(const [g,group] of chest.rolls.entries())for(const [i,row] of group.entries()){
   if(row.i==null)continue;checked++;
   const exact=idx.sources(row.i).find(x=>
    x.type==='chest'&&x.id===String(chest.i)&&
    x.roll===g+1&&x.rewardIndex===i);
   assert.ok(exact, 'Missing indexed chest reward '+chest.i+':'+g+':'+i);
   assert.equal(api.rewardSourcePosition(exact,chest.rolls),(g+1)+':'+i);
  }
 }
 assert.equal(checked,chestTotals.itemRewards);
 assert.equal(JSON.stringify(boxes),before);
});
test('source focus does not change item defaults, chance or group totals',()=>{
 const before=JSON.stringify(boxes),chest=byId(80106);
 rows(chest,80107).forEach(source=>api.rewardSourcePosition(source,chest.rolls));
 assert.equal(JSON.stringify(boxes),before);
 assert.deepEqual(chest.rolls[0].filter(x=>x.i===80107).map(x=>x.p),
  [5.88,11.76,23.53,58.82]);
});
test('UI retains original source-row identity across sorting and language redraw',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/const sourcePosition=String\(i\+1\)\+':'\+rowIndex/);
 assert.match(app,/'data-source-position':sourcePosition/);
 assert.match(app,/rewardSourcePosition\(\s*row,chestSource\?\.rolls\)/);
 assert.match(app,/card\.dataset\.sourcePosition===position/);
 assert.match(app,/wikiChestRewardFilter\.position=null/);
 assert.match(app,/position===null/);
});
test('browser covers source quantity selection and safe full reset',()=>{
 const browser=read('tests/browser-chest-reward.mjs');
 assert.match(browser,/sourceItem\(80107\)/);
 assert.match(browser,/crystalSource\(20\)/);
 assert.match(browser,/crystalSource\(3\)/);
 assert.match(browser,/data-source-position/);
 assert.match(browser,/wiki-chest-filter-reset/);
});


test('canonical same-name item cards focus actual reward item IDs',()=>{
 const items=JSON.parse(read('data/os/items.json'));
 const full=env.PandoraWikiData.build({
  chests:boxes,items,skills:{},souls:{},maps:{},monsters:{},drops:{},
  trades:{trades:[],npcs:{}},tables:{zoneDrops:[]},instances:[],meta:{}
 });
 const aliases=[
  {canonical:90054,actual:90069,chest:51005},
  {canonical:90055,actual:90070,chest:51008}
 ];
 for(const {canonical,actual,chest} of aliases){
  const row=full.sources(canonical).find(x=>
   x.type==='chest'&&x.id===String(chest)&&x.itemId===String(actual));
  assert.ok(row,'canonical item alias loses original reward '+actual);
  const target=byId(chest);
  assert.equal(api.rewardSourcePosition(row,target.rolls),'4:0');
  assert.equal(row.itemId,String(actual));
  assert.notEqual(row.itemId,String(canonical));
 }
 assert.match(read('pandora-studio-app.js'),/\.\.\.source,item:row\.itemId,position:/);
});

test('level-up chests keep the full list while highlighting one source alias',()=>{
 const app=read('pandora-studio-app.js');
 const browser=read('tests/browser-chest-reward.mjs');
 assert.match(app,/const positionalFocus=wikiChestRewardFilter\.id===String\(id\)/);
 assert.match(app,/wikiChestRewardFilter\.position===sourcePosition/);
 assert.match(app,/wikiChestRewardFilter\.item===String\(row\.i\)/);
 assert.match(app,/focused\?' highlighted':''/);
 assert.match(browser,/Level-up chests retain all independent guaranteed rewards/);
 assert.match(browser,/chosenAlias\.count\(\),1/);
 assert.match(browser,/chosenAlias\.first\(\)\.getAttribute\('data-reward-item'\),'90069'/);
});
