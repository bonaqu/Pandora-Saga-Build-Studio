import test from 'node:test';
import assert from 'node:assert/strict';
import {importer,review,readCatalog,readLegacy} from './helpers/catalog-d1-fixture.mjs';

// Updating a single supported source value must still work in every dataset.
// This guards against fixing false removals by suppressing genuine updates.
const cases=[
 ['meta','@dataset',data=>{data.meta.branchLabels.slash+=' · updated'}],
 ['classes','WARRIOR',data=>{data.classes.WARRIOR.hp.lv+=0.1}],
 ['skills','100000501',data=>{data.skills['100000501'].mana+=1}],
 ['items','1',data=>{data.items['1'].W+=1}],
 ['souls','101000',data=>{data.souls['101000'].effects[0].a+=1}],
 ['monsters','11101',data=>{data.monsters['11101'].level+=1}],
 ['drops','11101',data=>{data.drops['11101'].d[0].p=54}],
 ['maps','2001001',data=>{data.maps['2001001'].name+=' · updated'}],
 ['instances','@dataset',data=>{data.instances[0].name+=' · updated'}],
 ['racialPassives','HUMAN',data=>{data.racialPassives.HUMAN.skills=data.racialPassives.HUMAN.skills.slice(0,2)}],
 ['itemForth','2',data=>{data.itemForth['2']['2'][0].a+=1}],
 ['unison','12081',data=>{data.unison['12081'].rows[0].a.c+=1}],
 ['trades','@dataset',data=>{data.trades.trades[0].mats[0].n+=1}],
 ['tables','@dataset',data=>{data.tables.forge.rates[0].weapon-=1}],
 ['expertise','@dataset',data=>{data.expertise.limit.WARRIOR.slash+=1}],
 ['chests','@dataset',data=>{data.chests.boxes[1].rolls[2][0].p=14.28}],
 ['strings.en','items/1',data=>{data['strings.en'].items['1'].n+=' updated'}]
];

for(const [dataset,key,update] of cases){
 test('current source: a real '+dataset+' value change remains selectable and publishes only the chosen record',()=>{
  const previous=readCatalog(),raw=structuredClone(previous);
  update(raw);
  const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
  assert.deepEqual(Array.from(coverage.unsupported,row=>row.path+':'+row.reason),[],
   'Known canonical '+dataset+' values must not disappear into unsupported diagnostics');
  const findings=Array.from(importer.files).flatMap(name=>
   name==='meta'&&review.metadataOnlyTechnical(previous.meta,snapshot.meta)?[]:
   review.changes(name,previous[name],snapshot[name]));
  assert.deepEqual(findings.map(row=>[row.dataset,row.key,row.kind]),[[dataset,key,'changed']]);
  assert.equal(review.strictEqual(snapshot[dataset],raw[dataset]),true,
   'The supplied known value must remain exact, including nested array contents');
  const chosen=new Set([review.id(dataset,key)]);
  const combined=review.compose(previous,snapshot,chosen,importer.files);
  review.auditSelection(previous,snapshot,combined,chosen,importer.files);
  for(const name of importer.files.filter(name=>name!==dataset&&name!=='meta'))
   assert.equal(review.strictEqual(combined[name],previous[name]),true,
    'Selecting '+dataset+' must retain every '+name+' record');
  assert.equal(review.strictEqual(combined[dataset],raw[dataset]),true);
  importer.normalize(combined,readLegacy());
  assert.equal(review.strictEqual(raw[dataset],previous[dataset]),false);
 });
}

test('RU names and English translations produce independent exact review records',()=>{
 const previous=readCatalog(),raw=structuredClone(previous);
 raw.items['1'].name='Новое русское имя';
 raw['strings.en'].items['1'].n='New English name';
 raw['strings.en'].items['1'].d='New English description';
 delete raw['strings.en'].items['2'];
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(coverage.unsupported.length,0);
 const itemChanges=review.changes('items',previous.items,snapshot.items);
 const englishChanges=review.changes('strings.en',previous['strings.en'],snapshot['strings.en']);
 assert.deepEqual(Array.from(itemChanges,row=>row.key),['1']);
 assert.deepEqual(Array.from(englishChanges,row=>row.key),['items/1']);
 const englishOnly=review.compose(previous,snapshot,new Set([review.id('strings.en','items/1')]),importer.files);
 assert.equal(englishOnly.items['1'].name,previous.items['1'].name);
 assert.equal(englishOnly['strings.en'].items['1'].n,'New English name');
 assert.equal(englishOnly['strings.en'].items['1'].d,'New English description');
 assert.equal(review.strictEqual(englishOnly['strings.en'].items['2'],previous['strings.en'].items['2']),true);
});
