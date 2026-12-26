import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={};Function('window',read('pandora-studio-chest-presentation.js'))(env);
const view=env.PandoraStudioChestPresentation;
const catalog=JSON.parse(read('data/os/chests.json'));
const boxes=[...catalog.boxes,...catalog.npc];
const byId=id=>boxes.find(x=>x.i===id);
const plain=x=>JSON.parse(JSON.stringify(x));
test('80106 has four independent explicit crystal quantities',()=>{
 const rows=byId(80106).rolls;
 assert.deepEqual(plain(view.rewardQuantityFacets(rows).counts),{'3':1,'5':1,'10':1,'20':1});
 assert.deepEqual(rows.flat().map(view.rewardQuantityKey),['20','10','5','3']);
});
test('51060 has fifteen different source quantities',()=>{
 const f=view.rewardQuantityFacets(byId(51060).rolls);
 assert.equal(f.total,15);assert.equal(Object.keys(f.counts).length,15);
 assert.ok([35,40,45,95,100,105].every(x=>f.counts[x]===1));
});
test('Winter Chest 51061 retains every Snowflake quantity and the supplied probability',()=>{
 const rolls=byId(51061).rolls;
 assert.equal(rolls.length,1);
 const chances=[0.22,0.45,0.69,0.95,1.49,2.12,4.69,7.43,8.92,7.43,8.36,8.92,11.15,14.87,22.3];
 assert.deepEqual(rolls[0],chances.map((p,index)=>({i:300006,n:35+5*index,p})));
 const facets=view.rewardQuantityFacets(rolls);
 assert.equal(facets.total,15);
 assert.ok(rolls[0].every(row=>facets.counts[row.n]===1));
});
test('52010 has several quantities without changing source percentages',()=>{
 const b=byId(52010),original=JSON.stringify(b),f=view.rewardQuantityFacets(b.rolls);
 assert.equal(f.total,21);assert.equal(f.counts['1'],15);
 assert.equal(f.counts['10'],3);assert.equal(f.counts['20'],1);
 assert.equal(JSON.stringify(b),original);
});
test('51036 keeps 140 uniform quantity variants without extra facet',()=>{
 const f=view.rewardQuantityFacets(byId(51036).rolls);
 assert.equal(f.total,140);assert.deepEqual(plain(f.counts),{'1':140});
});
test('missing quantity differs from explicit one and malformed values',()=>{
 assert.equal(view.rewardQuantityKey({}),'unspecified');
 assert.equal(view.rewardQuantityKey({n:null}),'unspecified');
 assert.equal(view.rewardQuantityKey({n:1}),'1');
 assert.equal(view.rewardQuantityKey({n:999999}),'999999');
 for(const n of [0,-1,'1',1.5,NaN,Infinity,1000000])
  assert.equal(view.rewardQuantityKey({n}),'invalid');
});
test('quantity matches are exact and do not treat missing as one',()=>{
 assert.ok(view.rewardQuantityMatches('unspecified','unspecified'));
 assert.ok(view.rewardQuantityMatches('3','3'));
 assert.ok(view.rewardQuantityMatches('3','all'));
 assert.equal(view.rewardQuantityMatches('unspecified','1'),false);
 assert.equal(view.rewardQuantityMatches('invalid','3'),false);
 assert.equal(view.rewardQuantityMatches('3','5'),false);
});
test('invalid rows do not inflate valid facet counts',()=>{
 const f=view.rewardQuantityFacets([[{n:2},{n:2},{n:3},{},{n:null},{n:0},{n:'2'}]]);
 assert.equal(f.total,7);
 assert.deepEqual(plain(f.counts),{'2':2,'3':1,unspecified:2});
});
test('all chests and reward rows remain untouched after inspection',()=>{
 const before=JSON.stringify(catalog);let total=0;
 assert.equal(boxes.length,chestTotals.all);
 for(const box of boxes){
  const f=view.rewardQuantityFacets(box.rolls),rows=box.rolls.flat();
  assert.equal(f.total,rows.length);
  for(const row of rows){
   const key=view.rewardQuantityKey(row);
   if(key!=='invalid')assert.ok(view.rewardQuantityMatches(key,key));
  }
  total+=f.total;
 }
 assert.equal(total,chestTotals.rewards);assert.equal(JSON.stringify(catalog),before);
});
test('Encyclopedia uses source quantity without adding Hero Book stats',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/'data-reward-quantity':window.PandoraStudioChestPresentation.rewardQuantityKey\(row\)/);
 assert.match(app,/rewardQuantityFacets\(groups\)/);
 assert.match(app,/rewardQuantityMatches\(/);
 assert.match(app,/const filterSelectors=\[\.\.\.variantSelectors,quantitySelector\]/);
 assert.match(app,/quantity==='all'&&item==='all'/);
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-quantity-filter'));
});
test('real Chromium covers RU/EN exact choices and reset',()=>{
 const browser=read('tests/browser-chest-reward.mjs');
 assert.match(browser,/quantityPickerRu\.selectOption\('10'\)/);
 assert.match(browser,/quantityPickerRu\.selectOption\('3'\)/);
 assert.match(browser,/englishQuantity\.locator\('select'\)\.selectOption\('20'\)/);
 assert.match(browser,/wiki-chest-filter-reset/);
});
test('owner-editable caption reuses existing compact responsive select styling',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-wiki-polish.css');
 assert.ok(app.includes('["filterQuantity","Количество в награде","Reward quantity"]'));
 assert.ok(app.includes("chestBind(h('small'),'filterQuantity')"));
 assert.ok(app.includes('wiki-chest-variant-filter wiki-chest-quantity-filter'));
 assert.ok(css.includes('.wiki-chest-variant-select:focus-visible'));
});

test('quantity caption cannot alter the installed 0.948.0 editorial defaults',async()=>{
 const {buildEditorialDefaultsManifest}=await import('../scripts/plan-editorial-d1-defaults.mjs');
 const manifest=buildEditorialDefaultsManifest();
 assert.equal(manifest.release,'0.948.0');
 assert.equal(manifest.records.length,2734);
 assert.ok(!manifest.records.some(row=>
  row.recordKey==='guideedit.book.wiki.chest.text.filter-quantity'));
 const policy=read('scripts/plan-editorial-d1-defaults.mjs');
 assert.match(policy,/\['wikiChestDisplayRows','wiki.chest.text','wiki-chest-authorial',43,/);
 assert.match(policy,/'removeReward','filterQuantity','soulSlotsPrefix'/);
 assert.ok(!manifest.records.some(row=>
  row.recordKey==='guideedit.book.wiki.chest.text.soul-slots-prefix'));
});
