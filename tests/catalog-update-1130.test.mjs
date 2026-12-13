import test from 'node:test';
import assert from 'node:assert/strict';
import {createCatalogD1Fixture,importer,review,readCatalog,readLegacy,INITIAL}
 from './helpers/catalog-d1-fixture.mjs';

const reduced=catalog=>({...catalog,meta:{baseLocale:'ru',locales:['ru','en'],
 branchLabels:structuredClone(catalog.meta.branchLabels)}});
function selective(){
 const previous=readCatalog(),current=reduced(structuredClone(previous));
 current.items['1'].name+=' · source fixture';
 delete current.skills['500000001'];
 current.unison={};current.expertise={};delete current.tables.weaponPlus;
 const chosen=new Set([review.id('items','1')]);
 const combined=review.compose(previous,current,chosen,importer.files);
 return {previous,current,combined,prepared:importer.normalize(combined,readLegacy())};
}

test('reduced official metadata is inspected without changing source or inventing fingerprints',()=>{
 const {current,combined,prepared}=selective(),before=JSON.stringify(current);
 const evidence=importer.inspectSource(current,readLegacy());
 assert.equal(evidence.derivedCounts.length,12);
 assert.equal(evidence.derivedLocaleCounts.length,5);
 assert.equal(evidence.hasFingerprints,false);
 assert.equal(evidence.counts.items,Object.keys(current.items).length);
 assert.equal(JSON.stringify(current),before,'Inspection cannot rewrite upstream metadata');
 assert.equal(Object.hasOwn(combined.meta,'sha'),false);
 assert.equal(combined.meta.curated,true);
 assert.equal(prepared.counts.items,Object.keys(combined.items).length);
 assert.deepEqual(structuredClone(combined.skills['500000001']),readCatalog().skills['500000001'],
  'An unselected absent public record remains in the curated catalogue');
 assert.throws(()=>importer.normalize(current,readLegacy()),/Incomplete classes/,
  'Raw metadata cannot bypass strict publication normalization');
});
test('declared corrupt counts, incomplete files and unsafe record identities still fail closed',()=>{
 for(const change of [
  data=>{data.meta.counts={items:999999}},
  data=>{data.meta.counts={items:null}},
  data=>{data.meta.counts=[]},
  data=>{data.meta.localeCounts={en:{skills:999999}}},
  data=>{data.meta.sha={'items.csv':'not-a-fingerprint'}},
  data=>{delete data.souls},
  data=>{data.items['1'].id=2},
  data=>{data.instances.push(structuredClone(data.instances[0]))}
 ]){
  const source=reduced(readCatalog());change(source);
  assert.throws(()=>importer.inspectSource(source,readLegacy()));
 }
});

test('real SQLite: reviewed reduced source stages, CAS publishes, queues backup and reads back all 17 datasets',async()=>{
 const ownerValue=JSON.stringify({name:'Owner item name',nameEn:'Owner English name'});
 const fixture=createCatalogD1Fixture({overrides:{'itemedit.1':ownerValue}});
 try{
  const token=await fixture.login(),data=selective(),snapshot='ps-sqlite-1130-published';
  const denied=await fixture.request('/api/admin/catalog/publish',{
   snapshot,expectedActive:INITIAL,extraCounts:data.prepared.extraCounts});
  assert.equal(denied.status,401);
  await fixture.stage(snapshot,data.prepared,token);
  assert.equal(fixture.active(),INITIAL,'Staging is never publication');
  assert.equal(fixture.backup(snapshot),null);
  const response=await fixture.request('/api/admin/catalog/publish',{
   snapshot,expectedActive:INITIAL,extraCounts:data.prepared.extraCounts},token);
  assert.equal(response.status,200,await response.clone().text());
  assert.equal((await response.json()).active,snapshot);
  assert.equal(fixture.active(),snapshot);
  assert.equal(fixture.backup(snapshot).state,'pending');
  for(const name of importer.files){
   const result=await fixture.request('/api/catalog/'+(name==='strings.en'?'stringsEn':name)+'.json');
   assert.equal(result.status,200,name);
   assert.equal(result.headers.get('x-ps-catalog'),'d1');
   assert.equal(result.headers.get('x-ps-catalog-snapshot'),snapshot);
   assert.equal(review.strictEqual(await result.json(),data.combined[name]),true,name);
  }
  assert.equal((await fixture.request('/api/overrides').then(r=>r.json())).values['itemedit.1'],ownerValue,
   'Imported source cannot overwrite effective owner RU/EN edits');
  const old=fixture.sqlite.prepare("SELECT payload FROM catalog_entries WHERE snapshot=? AND dataset='items' AND record_key='1'").get(INITIAL);
  assert.equal(JSON.parse(old.payload).name,data.previous.items['1'].name);
  const skills=await fixture.request('/api/catalog/skills.json').then(response=>response.json());
  assert.deepEqual(skills['500000001'],data.previous.skills['500000001']);
  assert.equal(fixture.sqlite.prepare("SELECT COUNT(*) AS n FROM catalog_entries WHERE snapshot=? AND dataset='legacyLocale'").get(snapshot).n,
   fixture.normalized.counts.legacyLocale);
  const immutable=await fixture.request('/api/admin/catalog/batch',{
   snapshot,dataset:'items',records:[{key:'1',value:data.previous.items['1']}]},token);
  assert.equal(immutable.status,409,'Published source records are immutable');
 }finally{fixture.close()}
});

test('real SQLite: CAS race leaves the peer snapshot active and enqueues no unpublished backup',async()=>{
 const fixture=createCatalogD1Fixture();
 try{
  const token=await fixture.login(),data=selective(),snapshot='ps-sqlite-1130-conflict',peer='ps-sqlite-1130-peer';
  fixture.seed(peer,fixture.normalized,{activate:false});
  await fixture.stage(snapshot,data.prepared,token);
  fixture.hooks.beforeBatch=statements=>{
   if(!statements[0]?.sql.startsWith('UPDATE catalog_current'))return;
   fixture.hooks.beforeBatch=null;
   fixture.sqlite.prepare('UPDATE catalog_current SET snapshot=? WHERE id=1').run(peer);
  };
  const response=await fixture.request('/api/admin/catalog/publish',{
   snapshot,expectedActive:INITIAL,extraCounts:data.prepared.extraCounts},token);
  assert.equal(response.status,409,await response.clone().text());
  assert.equal(fixture.active(),peer);
  assert.equal(fixture.backup(snapshot),null,'A failed CAS must not create a durable outbox job');
 }finally{fixture.close()}
});

test('real SQLite: partial staging and a failed outbox insert cannot change the active pointer',async()=>{
 const fixture=createCatalogD1Fixture();
 try{
  const token=await fixture.login(),data=selective(),snapshot='ps-sqlite-1130-incomplete';
  await fixture.stage(snapshot,data.prepared,token,{omit:'souls'});
  const incomplete=await fixture.request('/api/admin/catalog/publish',{
   snapshot,expectedActive:INITIAL,extraCounts:data.prepared.extraCounts},token);
  assert.equal(incomplete.status,409);
  assert.match((await incomplete.json()).error,/Incomplete souls/);
  assert.equal(fixture.active(),INITIAL);assert.equal(fixture.backup(snapshot),null);
  const complete='ps-sqlite-1130-outbox-failure';
  await fixture.stage(complete,data.prepared,token);
  fixture.sqlite.exec("CREATE TRIGGER reject_backup BEFORE INSERT ON catalog_backup_jobs BEGIN SELECT RAISE(ABORT,'isolated outbox failure'); END");
  const oldError=console.error;let captured;
  console.error=(...args)=>{captured=args.map(String).join(' ')};
  let failed;
  try{failed=await fixture.request('/api/admin/catalog/publish',{
   snapshot:complete,expectedActive:INITIAL,extraCounts:data.prepared.extraCounts},token)}
  finally{console.error=oldError}
  assert.equal(failed.status,500);
  assert.match(captured,/isolated outbox failure/);
  assert.equal(fixture.active(),INITIAL,'SQLite must roll back pointer when outbox insertion fails');
  assert.equal(fixture.backup(complete),null);
 }finally{fixture.close()}
});
