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

// Reproduce the public OS website's compact representation. These fixtures
// deliberately differ from the complete D1 schema in the same ways as its
// actual exports: absent records/fields, stat summaries and identity lists.
function publicProjectionFixture(){
 const previous=readCatalog(),raw=reduced(structuredClone(previous));
 const pick=(row,fields)=>Object.fromEntries(fields.filter(key=>Object.hasOwn(row,key)).map(key=>[key,structuredClone(row[key])]));
 raw.items={
  '1':pick(previous.items['1'],['id','name','kind','slot','level','W','range','atkspeed','soulslot','classes','icon','desc']),
  '22051':pick(previous.items['22051'],['id','name','kind','slot','level','classes','icon','desc'])
 };
 raw.items['1'].st={abi:[0,0,1,0,0,0]};
 raw.items['22051'].effects=[{func:'EP_AURADAMAGE_CONST',a:2}];
 raw.skills={};
 for(const id of ['100000501','110101001','121701001']){
  raw.skills[id]=pick(previous.skills[id],['id','name','skillType','element','learnable','mana','cast',
   'cooldown','motion','range','rangeFromWeapon','branch','reqs','reqLevel','charLevel',
   'isLevelBased','prereq','classes','desc']);
  raw.skills[id].page=1;
 }
 raw.skills['121701001'].aoe=[6000];
 raw.skills['110101001'].dmg=1;raw.skills['110101001'].hits=2;
 raw.skills['100000501'].adds=[];
 raw.souls={'102007':pick(previous.souls['102007'],['id','name','slots','icon','desc'])};
 raw.souls['102007'].st={abi:[2,0,0,0,0,0]};
 raw.monsters={'11101':pick(previous.monsters['11101'],['id','name','level'])};
 raw.itemForth={'2':{'2':{mp:20},'7':{abi:[0,0,1,0,0,0],mp:60}}};
 raw.unison={};raw.expertise={};
 for(const row of Object.values(raw.classes))delete row.statCaps;
 for(const row of Object.values(raw.racialPassives)){delete row.key;delete row.raceId}
 raw.instances=previous.instances.map(({blurbRu,...row})=>structuredClone(row));
 raw.trades.trades=previous.trades.trades.slice(0,2).map(row=>pick(row,['id','i','mats','npc']));
 raw.trades.limitMeta={resetHour:previous.trades.limitMeta.resetHour};
 delete raw.tables.weaponPlus;delete raw.tables.magicPlus;
 raw.tables.exp=Object.fromEntries(Object.entries(previous.tables.exp).map(([id,row])=>[id,pick(row,['ability','skill'])]));
 raw.tables.forge.rates=previous.tables.forge.rates.map(row=>pick(row,['plus','weapon']));
 raw.tables.forge.gemTiers=previous.tables.forge.gemTiers.slice(0,3).map(row=>pick(row,['tier','rate','cost','sample']));
 raw.tables.forge.hammers=previous.tables.forge.hammers.filter(row=>row.id!==90035)
  .map(row=>pick(row,['id','role','pity','personal',...(row.role==='enchant'?['factor']:[])]));
 raw['strings.en'].items={'1':structuredClone(previous['strings.en'].items['1'])};
 raw['strings.en'].skills={};raw['strings.en'].monsters={};raw['strings.en'].souls={};
 return {previous,raw};
}
const comparableChanges=(previous,current)=>importer.files.flatMap(name=>
 name==='meta'&&review.metadataOnlyTechnical(previous.meta,current.meta)?[]:
 review.changes(name,previous[name],current[name]));

test('current-source projection treats compact omissions as coverage, without erasing D1 facts or claiming source equality',()=>{
 const {previous,raw}=publicProjectionFixture();
 const before=JSON.stringify(previous),received=JSON.stringify(raw);
 assert.ok(comparableChanges(previous,raw).length>1000,'The original comparison reproduces the mass false diff');
 const result=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(comparableChanges(previous,result.snapshot).length,0);
 assert.equal(result.coverage.unsupported.length,0);
 assert.equal(result.coverage.requiresReview,false);
 assert.ok(result.coverage.retainedRecords>1000);
 assert.ok(result.coverage.retainedFields>100);
 assert.ok(result.coverage.matchedSummaries>0);
 assert.deepEqual([...result.coverage.emptyDatasets].sort(),['expertise','unison']);
 for(const name of importer.files.filter(name=>name!=='meta'))
  assert.deepEqual(structuredClone(result.snapshot[name]),previous[name],name+' must retain every canonical fact');
 assert.equal(result.snapshot.meta.curated,true);
 assert.equal(Object.hasOwn(result.snapshot.meta,'sha'),false);
 assert.equal(JSON.stringify(previous),before);assert.equal(JSON.stringify(raw),received);
 assert.equal(importer.normalize(result.snapshot,readLegacy()).datasets.length,19);
});

test('a truly supplied zero, false, nullable clear or canonical empty effect list remains a reviewable change',()=>{
 const {previous,raw}=publicProjectionFixture();
 raw.items['1'].W=0;raw.items['1'].effects=[];delete raw.items['1'].st;
 raw.skills['100000501'].mana=0;raw.skills['100000501'].learnable=false;
 const successor=Object.keys(previous.skills).find(id=>previous.skills[id].prereq>0);
 raw.skills[successor]=structuredClone(previous.skills[successor]);raw.skills[successor].prereq=null;
 raw.maps['2001001'].mobs=[];
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(snapshot.items['1'].W,0);assert.deepEqual(structuredClone(snapshot.items['1'].effects),[]);
 assert.equal(snapshot.items['1'].PEN,previous.items['1'].PEN);
 assert.equal(snapshot.skills['100000501'].mana,0);assert.equal(snapshot.skills['100000501'].learnable,false);
 assert.equal(snapshot.skills[successor].prereq,null);assert.deepEqual(structuredClone(snapshot.maps['2001001'].mobs),[]);
 assert.equal(coverage.unsupported.length,0);
 const changes=comparableChanges(previous,snapshot);
 for(const [dataset,key] of [['items','1'],['skills','100000501'],['skills',successor],['maps','2001001']])
  assert.ok(changes.some(row=>row.id===review.id(dataset,key)),dataset+'/'+key);
 const chosen=new Set([review.id('items','1')]);
 const staged=review.compose(previous,snapshot,chosen,importer.files);
 review.auditSelection(previous,snapshot,staged,chosen,importer.files);
 assert.equal(staged.items['1'].W,0);assert.equal(staged.skills['100000501'].mana,previous.skills['100000501'].mana);
 assert.equal(staged.meta.curated,true);assert.equal(Object.hasOwn(staged.meta,'sha'),false);
 importer.normalize(staged,readLegacy());
});

test('selective item updates preserve each weapon PEN unless the source supplies a new number',()=>{
 const {previous,raw}=publicProjectionFixture();
 const weapons=Object.values(previous.items).filter(item=>item.slot==='weapon');
 raw.items=Object.fromEntries(weapons.map(({id,W})=>[id,{id,W:W+1}]));
 const picked=new Set(weapons.map(({id})=>review.id('items',String(id))));
 const stage=()=>{
  const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
  assert.equal(coverage.requiresReview,false);
  const staged=review.compose(previous,snapshot,picked,importer.files);
  review.auditSelection(previous,snapshot,staged,picked,importer.files);
  return staged.items;
 };
 const staged=stage();
 assert.equal(weapons.filter(w=>Number.isSafeInteger(w.PEN)).length,179);
 assert.deepEqual(weapons.filter(w=>w.PEN===null).map(w=>w.id),
  [251,298,299,451,651,851,1051,1251,1492,1651,1861,2041,2261,2441,2851]);
 for(const {id,W,PEN} of weapons){
  assert.ok(PEN===null||Number.isSafeInteger(PEN)&&PEN>=0,'typed PEN for weapon '+id);
  assert.equal(staged[id].W,W+1);
  assert.equal(staged[id].PEN,PEN,'preserve PEN for '+id);
 }
 assert.equal(staged[1].PEN,65);
 assert.equal(staged[51].PEN,0);
 raw.items[1].PEN=null;
 const missing=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(missing.snapshot.items[1].PEN,65);
 assert.equal(missing.coverage.requiresReview,true);
 raw.items[251].PEN=71;
 raw.items[1].PEN=66;
 raw.items[1482].PEN=0;
 const supplied=stage();
 assert.equal(supplied[1].PEN,66);
 assert.equal(supplied[251].PEN,71);
 assert.equal(supplied[1482].PEN,0);
 assert.equal(previous.items[1].PEN,65);
});

test('partial identity arrays retain omitted recipes, forge records and effect metadata while changing supplied values',()=>{
 const {previous,raw}=publicProjectionFixture();
 const recipe=previous.trades.trades[0];raw.trades.trades=[{id:recipe.id,gold:17}];
 raw.tables.forge.rates=[{plus:1,weapon:79}];
 raw.tables.forge.hammers=[{id:90073,factor:5}];
 raw.items['22051'].effects=[{func:'EP_AURADAMAGE_CONST',a:3}];
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(coverage.unsupported.length,0);
 assert.equal(snapshot.trades.trades.length,previous.trades.trades.length);
 assert.equal(snapshot.trades.trades[0].gold,17);
 assert.deepEqual(structuredClone(snapshot.trades.trades[0].mats),recipe.mats);
 assert.equal(snapshot.tables.forge.rates[0].weapon,79);
 assert.equal(snapshot.tables.forge.rates[0].armor,previous.tables.forge.rates[0].armor);
 assert.equal(snapshot.tables.forge.hammers.length,previous.tables.forge.hammers.length);
 assert.equal(snapshot.tables.forge.hammers.find(row=>row.id===90073).factor,5);
 const effect=snapshot.items['22051'].effects.find(row=>row.func==='EP_AURADAMAGE_CONST');
 assert.equal(effect.a,3);assert.equal(effect.dir,'TARGET');assert.equal(effect.b,null);
});

test('empty record registries do not authorize mass deletion, whereas empty per-skill requirements can clear requirements',()=>{
 const {previous,raw}=publicProjectionFixture();
 raw.classes={};raw.instances=[];raw.trades.trades=[];raw.chests.boxes=[];raw.chests.npc=[];
 raw.tables.forge.rates=[];raw.tables.forge.gemTiers=[];raw.tables.forge.hammers=[];
 const skill=Object.keys(previous.skills).find(id=>previous.skills[id].reqs?.length);
 raw.skills[skill]=structuredClone(previous.skills[skill]);raw.skills[skill].reqs=[];
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 for(const name of ['classes','instances','trades','chests'])
  assert.deepEqual(structuredClone(snapshot[name]),previous[name],name);
 assert.deepEqual(structuredClone(snapshot.tables.forge),previous.tables.forge);
 assert.deepEqual(structuredClone(snapshot.skills[skill].reqs),[]);
 assert.deepEqual([...coverage.unsupported].map(row=>row.reason+':'+row.path),['empty-required-dataset:classes']);
 assert.equal(coverage.requiresReview,true,'An empty required source cannot be claimed as a complete comparison');
 assert.ok(comparableChanges(previous,snapshot).some(row=>row.id===review.id('skills',skill)));
});

test('compact base-stat and hit-count changes update only unique existing canonical coefficients',()=>{
 const {previous,raw}=publicProjectionFixture();
 raw.items['1'].st.abi[2]=2;raw.souls['102007'].st.abi[0]=3;
 raw.itemForth['2']['2'].mp=25;raw.skills['110101001'].hits=3;
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(coverage.unsupported.length,0);
 assert.equal(snapshot.items['1'].effects.find(e=>e.func==='EP_AGILITY_CONST').a,2);
 const soul=snapshot.souls['102007'].effects.find(e=>e.func==='EP_VITARITY_CONST');
 assert.equal(soul.a,3);assert.equal(soul.b,1);assert.equal(soul.min,0);assert.equal(soul.max,10);
 const mana=snapshot.itemForth['2']['2'].find(e=>e.func==='EP_MAXMANA_CONST');
 assert.equal(mana.a,25);assert.equal(mana.b,0);
 const attack=snapshot.skills['110101001'].funcs.find(e=>e.ep==='EP_PLAYER_ATTACK');
 assert.deepEqual(structuredClone(attack.fv1),[0,0,0,3]);
 assert.equal(Object.hasOwn(snapshot.items['1'],'st'),false);
 assert.equal(Object.hasOwn(snapshot.skills['110101001'],'hits'),false);
 const changed=comparableChanges(previous,snapshot);
 for(const [group,id] of [['items','1'],['souls','102007'],['itemForth','2'],['skills','110101001']])
  assert.ok(changed.some(row=>row.id===review.id(group,id)),group+'/'+id);
});

test('known area tuple prefixes preserve their unseen component and still expose supplied changes',()=>{
 const {previous,raw}=publicProjectionFixture();
 raw.skills['121701001'].aoe=[6500];
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 assert.deepEqual(structuredClone(snapshot.skills['121701001'].aoe),[6500,2700]);
 assert.equal(coverage.unsupported.length,0);
 assert.ok(comparableChanges(previous,snapshot).some(row=>row.id===review.id('skills','121701001')));
});

test('new complete source records remain additions without removing absent known IDs',()=>{
 const {previous,raw}=publicProjectionFixture();
 raw.items['987654']={...structuredClone(previous.items['1']),id:987654,name:'New source item'};
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 const changed=comparableChanges(previous,snapshot);
 assert.equal(changed.length,1);assert.equal(changed[0].kind,'added');assert.equal(changed[0].key,'987654');
 assert.equal(snapshot.meta.counts.items,previous.meta.counts.items+1);
 assert.equal(coverage.unsupported.length,0);
 const selected=review.compose(previous,snapshot,new Set([changed[0].id]),importer.files);
 assert.equal(Object.keys(selected.items).length,Object.keys(previous.items).length+1);
 importer.normalize(selected,readLegacy());
});

test('unknown schemas and ambiguous compressed values are reported explicitly and never forged into equality',()=>{
 const {previous,raw}=publicProjectionFixture();
 raw.skills['121701001'].aoe=[6500,2700,99];
 raw.skills['100000501'].adds=['EP_NOT_IN_VERIFIED_FUNCTIONS'];
 raw.souls['102007'].slots=[];
 raw.items['1'].futureParameter={value:7};raw.items['1'].st.hp=12;
 raw.itemForth['2']['1']={hp:15};
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(coverage.requiresReview,true);
 for(const path of ['skills.121701001.aoe','skills.100000501.adds','souls.102007.slots',
  'items.1.futureParameter','items.1.st.hp','itemForth.2.1'])
  assert.ok(coverage.unsupported.some(row=>row.path===path),path+' must have a visible diagnostic');
 assert.deepEqual(structuredClone(snapshot.skills['121701001'].aoe),previous.skills['121701001'].aoe);
 assert.deepEqual(structuredClone(snapshot.souls['102007'].slots),previous.souls['102007'].slots);
 assert.equal(Object.hasOwn(snapshot.items['1'],'futureParameter'),false);
 assert.equal(Object.hasOwn(snapshot.itemForth['2'],'1'),Object.hasOwn(previous.itemForth['2'],'1'));
 assert.equal(comparableChanges(previous,snapshot).length,0,
  'Unsupported diagnostics are separate from claimed compatible gameplay changes');
});

test('source identities, missing datasets and unsafe object keys fail before candidate publication',()=>{
 for(const corrupt of [
  raw=>{raw.instances.push(structuredClone(raw.instances[0]))},
  raw=>{raw.trades.trades[0].id=String(raw.trades.trades[0].id)},
  raw=>{raw.tables.forge.rates.push(structuredClone(raw.tables.forge.rates[0]))},
  raw=>{raw.items['1'].id=2},
  raw=>{delete raw.items},
  raw=>{raw.items['1'].future=JSON.parse('{"__proto__":{"admin":true}}')}
 ]){
  const {previous,raw}=publicProjectionFixture();corrupt(raw);
  assert.throws(()=>review.prepareCurrentSource(previous,raw,importer.files),/identity|dataset|Unsafe/);
 }
});

test('null flags and required numeric skill values are unsupported, not implicit false or zero',()=>{
 const {previous,raw}=publicProjectionFixture();
 raw.skills['100000501'].mana=null;raw.skills['100000501'].learnable=null;
 raw.skills['100000501'].rangeFromWeapon=null;raw.items['1'].twoHanded=null;
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 for(const field of ['mana','learnable','rangeFromWeapon']){
  assert.equal(snapshot.skills['100000501'][field],previous.skills['100000501'][field]);
  assert.ok(coverage.unsupported.some(row=>row.path==='skills.100000501.'+field&&row.reason==='unexpected-null'));
 }
 assert.equal(snapshot.items['1'].twoHanded,previous.items['1'].twoHanded);
 assert.ok(coverage.unsupported.some(row=>row.path==='items.1.twoHanded'));
 assert.equal(comparableChanges(previous,snapshot).length,0);
 assert.equal(coverage.requiresReview,true);
});

test('empty essential public datasets retain known data but never report a successfully equal catalogue',()=>{
 const {previous,raw}=publicProjectionFixture();
 const essential=['classes','items','skills','souls','monsters'];
 for(const name of essential){raw[name]={};raw['strings.en'][name]={}}
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(coverage.requiresReview,true);
 assert.deepEqual([...coverage.unsupported.filter(row=>row.reason==='empty-required-dataset').map(row=>row.dataset)].sort(),essential.sort());
 for(const name of essential)assert.deepEqual(structuredClone(snapshot[name]),previous[name]);
 assert.equal(comparableChanges(previous,snapshot).length,0);
 assert.equal(coverage.unsupported.some(row=>['unison','expertise'].includes(row.dataset)),false,
  'Known optional empty projections are retained as coverage, not fabricated source failures');
});

test('new partial records and scalar-to-object corruption cannot become publishable additions',()=>{
 const {previous,raw}=publicProjectionFixture();
 raw.items['987654']={id:987654,name:'Partial item'};
 raw.skills['987655']={name:'Partial skill',mana:1};
 raw.trades.trades.push({id:987656,gold:17});
 raw.items['987657']={...structuredClone(previous.items['1']),id:987657,W:{raw:100}};
 raw.items['1'].W={raw:100};
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 for(const [group,id] of [['items','987654'],['skills','987655'],['items','987657']])
  assert.equal(Object.hasOwn(snapshot[group],id),false,group+'/'+id+' must not become a partial addition');
 assert.equal(snapshot.trades.trades.some(row=>row.id===987656),false);
 assert.equal(snapshot.items['1'].W,previous.items['1'].W);
 assert.equal(comparableChanges(previous,snapshot).length,0);
 for(const path of ['items.987654','skills.987655','trades.trades.987656','items.987657','items.1.W'])
  assert.ok(coverage.unsupported.some(row=>row.path===path),path);
 assert.equal(coverage.requiresReview,true);
 importer.normalize(snapshot,readLegacy());
});

test('partial effect ordering never places a new source row after a retained row that source puts later',()=>{
 const {previous,raw}=publicProjectionFixture();
 assert.equal(previous.items['231'].effects.length,2,'This fixture has an omitted effect after the matched first one');
 raw.items['231']={id:231,effects:[
  {func:'EP_FUTURE_NEW_CONST',dir:'TARGET',a:1,b:0},
  structuredClone(previous.items['231'].effects[0])
 ]};
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(review.strictEqual(snapshot.items['231'].effects,previous.items['231'].effects),true);
 assert.ok(coverage.unsupported.some(row=>row.path==='items.231.effects'&&row.reason==='partial-effect-order-is-ambiguous'));
 assert.equal(comparableChanges(previous,snapshot).length,0);
});

test('a funcs reorder or clear cannot leave a retained damage slot pointing at a different function',()=>{
 for(const replacement of ['reverse','clear']){
  const {previous,raw}=publicProjectionFixture(),skill=previous.skills['110101001'];
  assert.equal(skill.damage.slotIndex,1);assert.equal(skill.funcs[1].ep,'EP_PLAYER_ATTACK');
  raw.skills['110101001']={id:110101001,funcs:replacement==='clear'?[]:structuredClone(skill.funcs).reverse()};
  const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
  assert.equal(review.strictEqual(snapshot.skills['110101001'],skill),true,replacement);
  assert.ok(coverage.unsupported.some(row=>row.path==='skills.110101001.funcs'&&row.reason==='retained-damage-slot-changed'));
 }
 const {previous,raw}=publicProjectionFixture(),skill=previous.skills['110101001'];
 raw.skills['110101001']={id:110101001,funcs:structuredClone(skill.funcs).reverse(),damage:{slotIndex:0}};
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(snapshot.skills['110101001'].funcs[0].ep,'EP_PLAYER_ATTACK');
 assert.equal(snapshot.skills['110101001'].damage.slotIndex,0);
 assert.equal(snapshot.skills['110101001'].damage.kernel,'physical');
 assert.equal(coverage.unsupported.length,0,'An explicitly supplied valid new pointer remains a real source change');
 assert.ok(comparableChanges(previous,snapshot).some(row=>row.id===review.id('skills','110101001')));
});

test('known reward and material sequences retain omitted row metadata while exposing exact supplied changes',()=>{
 const {previous,raw}=publicProjectionFixture(),recipe=previous.trades.trades[0];
 raw.drops['11101']={d:previous.drops['11101'].d.map(({i,p})=>({i,p}))};
 raw.drops['11101'].d[0].p=54;
 raw.trades.trades=[{id:recipe.id,mats:[{i:recipe.mats[0].i,n:recipe.mats[0].n+1}]}];
 const chest=previous.chests.boxes.find(row=>row.i===51004);
 raw.chests.boxes=[{i:chest.i,rolls:chest.rolls.map(group=>group.map(({i,p})=>({i,p})))}];
 raw.chests.boxes[0].rolls[2][0].p=14.28;
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(coverage.unsupported.length,0);
 const expectedDrops=structuredClone(previous.drops['11101']);expectedDrops.d[0].p=54;
 assert.equal(review.strictEqual(snapshot.drops['11101'],expectedDrops),true,
  'Refinement bounds, quantities and Soul metadata survive a partial row');
 const updatedRecipe=snapshot.trades.trades.find(row=>row.id===recipe.id);
 assert.equal(updatedRecipe.mats[0].n,recipe.mats[0].n+1);
 assert.equal(review.strictEqual(updatedRecipe.npc,recipe.npc),true);
 const expectedChest=structuredClone(chest);expectedChest.rolls[2][0].p=14.28;
 assert.equal(review.strictEqual(snapshot.chests.boxes.find(row=>row.i===chest.i),expectedChest),true,
  'Reward counts and the existing Soul capacity survive a partial reward');
 assert.deepEqual(Array.from(comparableChanges(previous,snapshot),row=>[row.dataset,row.key]),
  [['drops','11101'],['trades','@dataset'],['chests','@dataset']]);
 raw.drops['11101'].d=[];raw.trades.trades[0].mats=[];raw.chests.boxes[0].rolls=[];
 const cleared=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(cleared.coverage.unsupported.length,0);
 assert.equal(cleared.snapshot.drops['11101'].d.length,0);
 assert.equal(cleared.snapshot.trades.trades.find(row=>row.id===recipe.id).mats.length,0);
 assert.equal(cleared.snapshot.chests.boxes.find(row=>row.i===chest.i).rolls.length,0);
});

test('invalid or incomplete new nested rewards are diagnostic and cannot silently remove known rows',()=>{
 const {previous,raw}=publicProjectionFixture(),recipe=previous.trades.trades[0];
 raw.drops['11101'].d[0].p=101;
 raw.trades.trades=[{id:recipe.id,mats:[{i:80001}]}];
 const chest=previous.chests.boxes.find(row=>row.i===51004);
 raw.chests.boxes=[{i:chest.i,rolls:[[{i:1,p:100}]]}];
 raw.items['1'].W+=1;
 const {snapshot,coverage}=review.prepareCurrentSource(previous,raw,importer.files);
 assert.equal(coverage.requiresReview,true);
 for(const path of ['drops.11101.d','trades.trades.'+recipe.id+'.mats','chests.boxes.51004.rolls.0'])
  assert.ok(coverage.unsupported.some(row=>row.path===path),path);
 for(const group of ['drops','trades','chests'])
  assert.equal(review.strictEqual(snapshot[group],previous[group]),true,group);
 assert.deepEqual(Array.from(comparableChanges(previous,snapshot),row=>[row.dataset,row.key]),[['items','1']],
  'An independently valid supplied game value still remains reviewable');
 importer.normalize(snapshot,readLegacy());
});
