import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const host={};
Function('window',read('pandora-studio-chest-presentation.js'))(host);
const view=host.PandoraStudioChestPresentation;
const boxes=JSON.parse(read('data/os/chests.json'));
const chest=[...boxes.boxes,...boxes.npc].find(x=>x.i===51036);
const itemSources=chest.rolls.flat().filter(x=>x.i===21001);
const plain=x=>JSON.parse(JSON.stringify(x));

test('source navigation keeps exact Soul 1/2/3 parameters per belt reward',()=>{
 assert.equal(itemSources.length,3);
 assert.deepEqual(itemSources.map(row=>view.rewardVariantSelection(row).soul).sort(),
  ['1','2','3']);
});
test('source navigation preserves exact explicit refinement values including zero',()=>{
 assert.deepEqual(plain(view.rewardVariantSelection({soul:0,plus:10})),
  {soul:'0',plus:'10'});
 assert.deepEqual(plain(view.rewardVariantSelection({soul:3,plus:0})),
  {soul:'3',plus:'0'});
});
test('omitted and null source variants never imply zero or fake Souls',()=>{
 for(const data of [{},{soul:null,plus:null},{soul:undefined,plus:undefined}])
  assert.deepEqual(plain(view.rewardVariantSelection(data)),{soul:'all',plus:'all'});
});
test('corrupt vectors and future unknown types never preselect source counts',()=>{
 for(const bad of ['2',-1,2.1,NaN,Infinity,4])
  assert.equal(view.rewardVariantSelection({soul:bad}).soul,'all');
 for(const bad of ['3',-1,0.5,NaN,Infinity,11])
  assert.equal(view.rewardVariantSelection({plus:bad}).plus,'all');
});
test('reward source focus never mutates the canonical catalog',()=>{
 const before=JSON.stringify(chest);
 for(const row of chest.rolls.flat())view.rewardVariantSelection(row);
 assert.equal(JSON.stringify(chest),before);
});
test('one item has three variants but only one matches item ID plus Soul 2',()=>{
 const matching=chest.rolls.flat().filter(row=>row.i===21001&&
  view.rewardVariantMatches(view.rewardVariantKeys(row),'2','all'));
 assert.equal(matching.length,1);
 assert.equal(matching[0].soul,2);
});
test('item source click adjusts a local filter before existing Wiki navigation',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/function wikiLink\(text,type,id,highlight=null,beforeOpen=null\)/);
 assert.match(app,/if\(typeof beforeOpen==='function'\)beforeOpen\(displayId\);/);
 assert.match(app,/openWiki\(type,displayId,highlight\);/);
 assert.match(app,/rewardVariantSelection\(row\)/);
 // Canonical Wiki item IDs may differ from the actual source reward ID.
 assert.match(app,/item:row\.itemId/);
 assert.match(app,/'data-reward-item':row.i==null\?'':String\(row.i\)/);
});
test('reset exposes the entire chest without altering source percentages',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/class:'wiki-chest-filter-reset'/);
 assert.match(app,/soul:'all',plus:'all',quantity:'all',item:'all'/);
 assert.match(app,/sourceFocus.hidden=item==='all'/);
 assert.match(app,/card.dataset.rewardItem===item/);
 assert.match(app,/if\(unfiltered\)/);
 assert.match(app,/gallery.dataset.filtered=unfiltered\?'false':'true'/);
});
test('source focus remains accessible in bilingual and mobile layouts',()=>{
 const app=read('pandora-studio-app.js');
 const css=read('pandora-studio-wiki-polish.css');
 assert.ok(app.includes("wt('Из карточки предмета: ','From item card: ')"));
 assert.ok(app.includes("wt('Сбросить фильтры','Reset filters')"));
 assert.match(css,/\.wiki-chest-filter-reset:focus-visible/);
 assert.match(css,/\.wiki-chest-filter-reset\[hidden\]\{display:none!important\}/);
});
test('real Chromium enters from item ID 21001 and clears exact variant focus',()=>{
 const browser=read('tests/browser-chest-reward.mjs');
 assert.match(browser,/targetSource\.locator\('a\[href\^="#wiki\/chest\/51036\/"\]'\)\.click/);
 assert.match(browser,/wiki-chest-variant-soul'\)\.count\(\),0/);
 assert.match(browser,/node\.dataset\.rewardItem==='21001'&&node\.dataset\.rewardSoul==='2'/);
 assert.match(browser,/focusedCards\.count\(\),1/);
 assert.match(browser,/focusedCards\.count\(\),140/);
 assert.match(browser,/reset\.click\(\)/);
});
