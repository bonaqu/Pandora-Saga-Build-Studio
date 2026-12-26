import {chestTotals} from './helpers/chest-reference-counts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const env={window:{}};
vm.runInNewContext(read('pandora-studio-search-field.js'),env);
vm.runInNewContext(read('pandora-studio-chest-presentation.js'),env);
const search=env.window.PandoraSearchField;
const model=env.window.PandoraStudioChestPresentation;
const boxes=JSON.parse(read('data/os/chests.json'));
const items=JSON.parse(read('data/os/items.json'));
const en=JSON.parse(read('data/os/strings.en.json')).items;
const chests=[...boxes.boxes,...boxes.npc];
const byId=id=>chests.find(x=>x.i===id);
const rows=id=>byId(id)?.rolls.flat()||[];
const corpus=row=>row.i==null?'gold золото':
  String(row.i)+' '+(items[row.i]?.name||'')+' '+(en[row.i]?.n||'');
const selected=(id,q)=>rows(id).filter(row=>search.compile(q)(corpus(row)));
test('source inventory remains exactly readable across every chest and search',()=>{
 const snapshot=JSON.stringify([boxes,items,en]);
 assert.equal(chests.length,chestTotals.all);
 let count=0,match=0;
 for(const chest of chests){
  const found=rows(chest.i);count+=found.length;
  assert.equal(selected(chest.i,'').length,found.length);
  assert.equal(selected(chest.i,'   ').length,found.length);
  for(const entry of found)if(entry.i!=null){
   match++;assert.ok(search.matches(corpus(entry),String(entry.i)));
  }
 }
 assert.equal(count,chestTotals.rewards);
 assert.equal(match,chestTotals.itemRewards);
 assert.equal(JSON.stringify([boxes,items,en]),snapshot);
});
test('exact belt source ID returns the three DISTINCT ancient-king reward rows',()=>{
 assert.equal(rows(51036).length,140);
 const matching=selected(51036,'21001');
 assert.equal(matching.length,3);
 assert.ok(matching.every(row=>row.i===21001));
 assert.equal(selected(51036,'пояс').some(row=>row.i===21001),true);
 assert.equal(selected(51036,'BELT').some(row=>row.i===21001),true);
});
test('both OS localized names and combined word queries match the same identity',()=>{
 assert.equal(items[80107].name,'Крупица редкого кристалла');
 assert.equal(en[80107].n,'Odd Crystal Fragment');
 for(const q of ['80107','КРУПИЦА','кристалла','odd crystal','fragment odd',
  '80107 fragment','крупица 80107']){
  assert.equal(selected(80106,q).length,4,q);
 }
 assert.equal(selected(80106,'not-a-real-item').length,0);
});
test('same item remains as 15 separate source variants after text search',()=>{
 assert.equal(rows(51060).length,15);
 const id=rows(51060)[0].i;
 assert.ok(rows(51060).every(row=>row.i===id));
 assert.equal(selected(51060,String(id)).length,15);
});
test('query matching is case, whitespace, NFKC and e/ё insensitive',()=>{
 assert.ok(search.matches('21001   Пояс    Belt','   21001  ПОЯС '));
 assert.ok(search.matches('Клёпка','клепка'));
 assert.ok(search.matches('Ｂｅｌｔ','belt'));
 assert.equal(search.matches('21001 Пояс Belt','Belt 80107'),false);
});
test('numeric-only search refuses substring ID collisions',()=>{
 const all=rows(51036);
 assert.ok(all.some(row=>row.i===221)&&all.some(row=>row.i===2221));
 assert.ok(selected(51036,'221').length>all.filter(row=>row.i===221).length);
 const app=read('pandora-studio-app.js');
 assert.ok(app.includes('const exactItemId=/^[1-9][0-9]*$/.test(searchQuery)'));
 assert.ok(app.includes('card.dataset.rewardItem===exactItemId'));
});
test('search and source quantity are independent facets',()=>{
 const material=rows(80106),count=material.filter(row=>
  search.matches(corpus(row),'fragment')&&model.rewardQuantityMatches(
   model.rewardQuantityKey(row),'10'));
 assert.equal(count.length,1);
 assert.equal(count[0].n,10);
 assert.deepEqual(rows(80106).map(row=>row.n),[20,10,5,3]);
});
test('RU and EN item aliases never rewrite reward source variant identity',()=>{
 const original=JSON.stringify(rows(51036));
 const rowsWithId=selected(51036,'21001');
 assert.ok(rowsWithId.some(row=>row.soul===2));
 assert.equal(selected(51036,'belt').filter(row=>row.i===21001).length,3);
 assert.equal(JSON.stringify(rows(51036)),original);
});
test('source-only text search never invents gold item IDs',()=>{
 const gold=rows(52002).filter(row=>row.i==null&&Array.isArray(row.gold));
 assert.ok(gold.length>0);
 assert.ok(search.matches(corpus(gold[0]),'золото'));
 assert.ok(search.matches(corpus(gold[0]),'GOLD'));
 assert.equal(search.matches(corpus(gold[0]),'21001'),false);
});
test('real search is wired into the reward cards, not the global encyclopedia filter',()=>{
 const app=read('pandora-studio-app.js');
 assert.match(app,/class:'wiki-chest-reward-search'/);
 assert.match(app,/'data-reward-search':row\.i==null\?'gold золото':/);
 assert.match(app,/String\(row\.i\)\+' '\+searchTerms\('item',String\(row\.i\)\)/);
 assert.match(app,/PandoraSearchField\.compile\(searchQuery\)/);
 assert.ok(app.includes('const exactItemId=/^[1-9][0-9]*$/.test(searchQuery)'));
 assert.ok(app.includes('card.dataset.rewardItem===exactItemId'));
 assert.match(app,/nameMatches\(card\.dataset\.rewardSearch\|\|''\)/);
 assert.match(app,/const fromItem=wikiChestRewardFilter\.item!=='all'/);
 assert.ok(app.includes('ensureEnglishCatalog({persistReconciled:false}).then(english=>'));
 assert.ok(app.includes('if(!english||!rewardSearch.isConnected)return'));
 assert.ok(app.includes("rewardId+' '+searchTerms('item',rewardId)"));
 assert.match(app,/wikiChestRewardFilter\.position=null/);
});
test('lazy EN catalog fills chest search terms without remounting an active input',()=>{
 const app=read('pandora-studio-app.js');
 const marker=app.indexOf('if(rewardSearch&&!officialEnglish){');
 assert.ok(marker>0);
 const hook=app.slice(marker,marker+850);
 assert.ok(hook.includes('ensureEnglishCatalog({persistReconciled:false})'));
 assert.ok(hook.includes('rewardSearch.isConnected'));
 assert.ok(hook.includes('searchCache.clear()'));
 assert.ok(hook.includes('rewardCard.dataset.rewardSearch='));
 assert.ok(hook.includes('applyRewardFilter()'));
 assert.ok(!hook.includes('replaceChildren('));
});
test('large chest search, reset and mobile styling keep existing facets',()=>{
 const app=read('pandora-studio-app.js'),css=read('pandora-studio-wiki-polish.css');
 assert.match(app,/const rewardSearch=facets\.total>=15/);
 assert.match(app,/rewardSearch\.oninput=\(\)=>/);
 assert.match(app,/if\(rewardSearch\)rewardSearch\.value=''/);
 assert.match(app,/\.\.\.\(rewardSearch\?\[rewardSearch\]:\[\]\)/);
 assert.match(css,/\.wiki-chest-reward-filters \.wiki-chest-reward-search/);
 assert.match(css,/@media\(max-width:600px\)/);
 assert.ok(!read('pandora-studio-hero-book.js').includes('wiki-chest-reward-search'),
  'General reward catalog must not become a Hero Book stat');
});

test('item-origin search clears both model and displayed equipment slot facet',()=>{
 const app=read('pandora-studio-app.js');
 const start=app.indexOf('rewardSearch.oninput=()=>{');
 const end=app.indexOf("}else wikiChestRewardFilter.query='';",start);
 assert.ok(start>0&&end>start,'Chest search callback must remain mounted');
 const handler=app.slice(start,end);
 assert.match(handler,/wikiChestRewardFilter\.slot='all'/);
 assert.match(handler,/if\(slotFilter\)slotFilter\.querySelector\('select'\)\.value='all'/);
 assert.match(handler,/wikiChestRewardFilter\.item='all'/);
 const reset=app.slice(app.indexOf("class:'wiki-chest-filter-reset'"),app.indexOf("const toolbar=chestBind(h('div',{class:'wiki-chest-reward-filters'"));
 assert.match(reset,/\(rewardSearch\|\|typeFilter\)\.focus\(\{preventScroll:true\}\)/);
});
test('source-item search and active layout are covered in real RU/EN Chromium',()=>{
 const script=read('tests/browser-chest-reward-search-1068.mjs');
 assert.match(script,/sourceLink\.click\(\)/);
 assert.match(script,/await slotPicker\.selectOption\('weapon'\)/);
 assert.match(script,/slotPicker\.inputValue\(\),'all'/);
 assert.match(script,/layout\.rows<=2/);
 assert.match(script,/document\.activeElement/);
 assert.ok(read('pandora-studio-wiki-polish.css').includes('@media(max-width:760px)'));
});
