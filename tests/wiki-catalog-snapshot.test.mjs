import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../worker/index.js';

const source=readFileSync(new URL('../pandora-studio-encyclopedia-catalog.js',import.meta.url),'utf8');
const host={};
Function('window',source)(host);
const loader=host.PandoraWikiCatalog;

function catalog(identity='local'){
 const ids=Object.fromEntries(['items','monsters','maps','instances','drops',
  'trades','skills','souls','racialPassives'].map(key=>[key,1]));
 return {
  meta:{schemaVersion:1,counts:ids},
  items:{1:{id:1,name:identity,icon:'I_000001_00'}},
  monsters:{1:{id:1,name:'Monster',level:1}},
  maps:{1:{id:1,name:'Map',mobs:[1]}},
  instances:[{id:1,name:'Dungeon',mobs:[1]}],
  drops:{1:{d:[]}},trades:{trades:[{id:1,i:1,npc:[1]}],
   npcs:{1:{name:'Merchant'}},mapNames:{}},
  tables:{zoneDrops:[]},chests:{boxes:[{i:1,rolls:[[]]}],npc:[]},
  skills:{1:{id:1,name:'Racial Passive',skillType:'PASSIVE',branch:'race'}},
  racialPassives:{HUMAN:{raceId:1,key:'HUMAN',skills:[1]}},
  souls:{1:{id:1,name:'Soul',icon:'I_000001_00'}}
 };
}
function mockFetch(remote,local,{broken=null,snapshots=null,fail=null,provenance='d1'}={}){
 const paths=[],snapshotFor=key=>snapshots?.[key]||'snapshot-a';
 const fetcher=async(url)=>{
  paths.push(url);
  const isRemote=url.includes('/api/catalog/'),key=url.split('/').pop().replace('.json','');
  if(isRemote&&fail===key)return{ok:false,status:503};
  const value=structuredClone((isRemote?remote:local)[key]);
  if(isRemote&&key===broken)delete value?.id;
  return {ok:true,status:200,headers:{get:name=>name==='x-ps-catalog-snapshot'?
   (isRemote?snapshotFor(key):null):
   name==='x-ps-catalog'&&isRemote?provenance:null},json:async()=>value};
 };
 return {fetcher,paths};
}

test('published Wiki is D1-only even when a caller forgets strict and tries to force a local fixture',async()=>{
 const publicHost={location:{hostname:'bonaqu.github.io'}};
 Function('window',source)(publicHost);
 const publicLoader=publicHost.PandoraWikiCatalog;
 const mock=mockFetch(catalog('remote'),catalog('old backup'),{fail:'souls'});
 await assert.rejects(publicLoader.load({
  api:'https://worker.example',fetcher:mock.fetcher
 }),/souls HTTP 503/);
 assert.equal(mock.paths.filter(url=>url.startsWith('./data/os/')).length,0,
  'Public live D1 errors must not read an archived game catalog');
 const forbidden=mockFetch(catalog('remote'),catalog('old backup'));
 await assert.rejects(publicLoader.load({
  api:'https://worker.example',fetcher:forbidden.fetcher,preferLocal:true
 }),/только из D1/);
 assert.equal(forbidden.paths.length,0,'Public fixture override is rejected before any request');

 const localHost={location:{hostname:'127.0.0.1'}};
 Function('window',source)(localHost);
 const localMock=mockFetch(catalog('remote'),catalog('isolated QA fixture'),{fail:'souls'});
 const restored=await localHost.PandoraWikiCatalog.load({
  api:'https://worker.example',fetcher:localMock.fetcher
 });
 assert.equal(restored.source,'local');
 assert.equal(restored.data.items[1].name,'isolated QA fixture');
});

test('racial passive registry and skills must come from the same snapshot',async()=>{
 const remote=catalog('remote'),local=catalog('archive');
 const mock=mockFetch(remote,local);
 const loaded=await loader.load({api:'https://worker.example',fetcher:mock.fetcher,strict:true});
 assert.deepEqual(loaded.data.racialPassives,remote.racialPassives);
 assert.ok(mock.paths.some(path=>path.endsWith('/racialPassives.json')));
 const invalid=catalog('bad');invalid.racialPassives.HUMAN.skills=[999];
 assert.throws(()=>loader.validate(invalid),/связи расовых пассивок/);
 const wrongKind=catalog('wrong');wrongKind.skills[1].skillType='ENEMY';
 assert.throws(()=>loader.validate(wrongKind),/связи расовых пассивок/);
 const broken=mockFetch(invalid,local);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:broken.fetcher,strict:true}),/связи расовых пассивок/);
});
test('published race count, unique ownership and the registry key are validated',()=>{
 const source=catalog('complete');
 assert.doesNotThrow(()=>loader.validate(source));
 const count=catalog('partial');
 count.meta.counts.racialPassives=2;
 assert.throws(()=>loader.validate(count),/Неполный каталог расовых пассивок/);
 const noCount=catalog('missing count');
 delete noCount.meta.counts.racialPassives;
 assert.throws(()=>loader.validate(noCount),/Неполный каталог расовых пассивок/);
 const duplicated=catalog('duplicated');
 duplicated.meta.counts.racialPassives=2;
 duplicated.racialPassives.ELF={raceId:2,key:'ELF',skills:[1]};
 assert.throws(()=>loader.validate(duplicated),/связи расовых пассивок/,
  'The same skill may not belong to two races');
 const repeated=catalog('repeated skill');
 repeated.racialPassives.HUMAN.skills=[1,1];
 assert.throws(()=>loader.validate(repeated),/связи расовых пассивок/,
  'Duplicate IDs within a race must not inflate its roster');
 const mismatched=catalog('bad key');
 mismatched.racialPassives.HUMAN.key='ELF';
 assert.throws(()=>loader.validate(mismatched),/связи расовых пассивок/);
 const duplicateRace=catalog('duplicate race ID');
 duplicateRace.meta.counts.racialPassives=2;
 duplicateRace.racialPassives.ELF={raceId:1,key:'ELF',skills:[2]};
 duplicateRace.skills[2]={id:2,name:'Second passive',skillType:'PASSIVE',branch:'race'};
 assert.throws(()=>loader.validate(duplicateRace),/связи расовых пассивок/);
});
test('D1 snapshots are atomic and old object-shaped instances become iterable',async()=>{
 const current=catalog('online'),local=catalog('local');
 current.instances={'1':current.instances[0]};
 const mock=mockFetch(current,local);
 const res=await loader.load({api:'https://worker.example',fetcher:mock.fetcher});
 assert.equal(res.source,'d1');
 assert.equal(res.snapshot,'snapshot-a');
 assert.equal(res.data.items[1].name,'online');
 assert.ok(Array.isArray(res.data.instances));
 assert.equal(res.data.instances[0].name,'Dungeon');
 assert.equal(mock.paths.length,loader.keys.length);
});
test('a D1 reply without a snapshot identifier cannot silently mix releases',async()=>{
 const remote=catalog('remote'),local=catalog('bundled'),mock=mockFetch(remote,local);
 const fallback=await loader.load({api:'https://worker.example',fetcher:async(url,opts)=>{
  const response=await mock.fetcher(url,opts);
  if(url.includes('/api/catalog/'))response.headers={get:()=>null};
  return response;
 }});
 assert.equal(fallback.source,'local');
 assert.equal(fallback.data.items[1].name,'bundled');
});
test('broken D1 cross-links cause an atomic fallback instead of dead encyclopedia pages',async()=>{
 const remote=catalog('remote'),safe=catalog('safe');
 remote.maps[1].mobs=[999];
 assert.throws(()=>loader.validate(remote),/связи игрового каталога/);
 const mock=mockFetch(remote,safe);
 const res=await loader.load({api:'https://worker.example',fetcher:mock.fetcher});
 assert.equal(res.source,'local');
 assert.equal(res.data.items[1].name,'safe');
 assert.deepEqual(res.data.maps[1].mobs,[1]);
});
test('one unavailable D1 dataset switches the ENTIRE catalog to local files',async()=>{
 const mock=mockFetch(catalog('online'),catalog('local'),{fail:'souls'});
 const res=await loader.load({api:'https://worker.example',fetcher:mock.fetcher});
 assert.equal(res.source,'local');
 assert.equal(res.data.items[1].name,'local');
 assert.equal(res.data.souls[1].name,'Soul');
 assert.equal(mock.paths.filter(x=>x.startsWith('./data/os/')).length,loader.keys.length);
});
test('cross-snapshot D1 requests never mix different published releases',async()=>{
 const mock=mockFetch(catalog('new'),catalog('safe'),{
  snapshots:{souls:'snapshot-b'}
 });
 const res=await loader.load({api:'https://worker.example',fetcher:mock.fetcher});
 assert.equal(res.source,'local');
 assert.equal(res.data.items[1].name,'safe');
});
test('D1 dataset with an incomplete count falls back without partial records',async()=>{
 const current=catalog('online'); current.items={};
 const mock=mockFetch(current,catalog('safe'));
 const res=await loader.load({api:'https://worker.example',fetcher:mock.fetcher});
 assert.equal(res.source,'local');
 assert.equal(res.data.items[1].name,'safe');
});
test('the bundled real OS snapshots satisfy the same schema and catalog counts',()=>{
 const data={};
 for(const key of loader.keys)data[key]=JSON.parse(readFileSync(
  new URL('../data/catalog-history/pre-2026-11-15/'+key+'.json',import.meta.url),'utf8'));
 const checked=loader.validate(data);
 assert.equal(Object.keys(checked.items).length,checked.meta.counts.items);
 assert.equal(checked.instances.length,checked.meta.counts.instances);
 assert.equal(Object.keys(checked.racialPassives).length,
  checked.meta.counts.racialPassives);
 assert.equal(new Set(Object.values(checked.racialPassives)
  .flatMap(race=>race.skills)).size,18);
});
test('Cloudflare public instances endpoint returns an array and snapshot header',async()=>{
 const req=new Request('https://worker.example/api/catalog/instances.json',{
  headers:{Origin:'https://bonaqu.github.io'}
 });
 const env={DB:{prepare(sql){
  if(sql.includes('FROM catalog_current'))return{first:async()=>({
   snapshot:'published-a',published_at:1,expected_counts:'{}'
  })};
  if(sql.includes('FROM catalog_entries'))return{bind:()=>({all:async()=>({
   results:[{record_key:'3',payload:JSON.stringify({id:3,name:'Dungeon'})}]
  })})};
  throw Error('Unexpected SQL '+sql);
 }}};
 const response=await worker.fetch(req,env);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('x-ps-catalog-snapshot'),'published-a');
 assert.match(response.headers.get('access-control-expose-headers'),/X-PS-Catalog-Snapshot/);
 const data=await response.json();
 assert.ok(Array.isArray(data));
 assert.equal(data[0].id,3);
});

test('validated local encyclopedia preview avoids a slow D1 request',async()=>{
 const current=catalog('D1'),archived=catalog('archived');
 const mock=mockFetch(current,archived);
 const response=await loader.load({api:'https://worker.example',
  fetcher:mock.fetcher,preferLocal:true});
 assert.equal(response.source,'local');
 assert.equal(response.data.items[1].name,'archived');
 assert.equal(mock.paths.filter(url=>url.includes('/api/catalog/')).length,0);
 assert.equal(mock.paths.length,loader.keys.length);
});

test('strict production Wiki refuses a broken D1 snapshot instead of silently loading an archive',async()=>{
 const mock=mockFetch(catalog('current'),catalog('archived'),{fail:'souls'});
 await assert.rejects(
  loader.load({api:'https://worker.example',fetcher:mock.fetcher,strict:true}),
  /souls HTTP 503/);
 assert.equal(mock.paths.filter(url=>url.startsWith('./data/os/')).length,0);
});

test('obsolete source hashes cannot rewrite D1 gameplay stats using a stale archive',async()=>{
 const remote=catalog('remote'),archive=catalog('archive');
 const oldD1={ 'monster/monster.csv':'e1fd89f70113314a',
  'monster/monster_dropitem.csv':'685de58dcd1e1758',
  'monster/spdrop_item.csv':'1ab5e9493f456a2f'};
 const oldArchive={'monster/monster.csv':'b99edf06cb49f754',
  'monster/monster_dropitem.csv':'db74bd36aa98c301',
  'monster/spdrop_item.csv':'e2b35f9dad68f0f3'};
 remote.meta.sha=oldD1;archive.meta.sha=oldArchive;
 remote.meta.counts.monsters=2;archive.meta.counts.monsters=2;
 remote.monsters['43650']={id:43650,name:'Boss',life:3000000,resists:{physical:20}};
 archive.monsters['43650']={id:43650,name:'Boss',life:5000000,resists:{physical:10}};
 const mock=mockFetch(remote,archive);
 const loaded=await loader.load({api:'https://worker.example',fetcher:mock.fetcher,strict:true});
 assert.equal(loaded.source,'d1');
 assert.equal(loaded.data.monsters['43650'].life,3000000);
 assert.equal(loaded.data.monsters['43650'].resists.physical,20);
 assert.equal(loaded.overlay,undefined);
 assert.equal(mock.paths.filter(x=>x.startsWith('./data/os/')).length,0,
  'A valid D1 snapshot must not trigger hidden monster/loot archive GETs');
});
test('the read-only Russian dungeon translation bridge remains source-matched',async()=>{
 const remote=catalog('remote'),archive=catalog('archive');
 remote.instances[0].blurb='Current English game description';
 archive.instances[0].blurb='Current English game description';
 archive.instances[0].blurbRu='Подтверждённый русский перевод';
 const first=mockFetch(remote,archive);
 const corrected=await loader.load({api:'https://worker.example',fetcher:first.fetcher});
 assert.equal(corrected.data.instances[0].blurbRu,archive.instances[0].blurbRu);
 assert.equal(corrected.data.instances[0].blurb,remote.instances[0].blurb);
 archive.instances[0].blurb='Different historic game text';
 const second=mockFetch(remote,archive);
 const unchanged=await loader.load({api:'https://worker.example',fetcher:second.fetcher});
 assert.equal(unchanged.data.instances[0].blurbRu,undefined,
  'Never borrow a translation for a different original description');
});


test('encyclopedia rejects a forged D1 provenance despite matching snapshot IDs',async()=>{
 const remote=catalog('forged'),safe=catalog('safe');
 const fake=mockFetch(remote,safe,{provenance:'archive'});
 const loaded=await loader.load({api:'https://worker.example',fetcher:fake.fetcher});
 assert.equal(loaded.source,'local');
 assert.equal(loaded.data.items['1'].name,'safe');
 const strict=mockFetch(remote,safe,{provenance:'archive'});
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:strict.fetcher,strict:true}),/не подтвердил источник D1/);
 assert.equal(strict.paths.filter(path=>path.startsWith('./data/os/')).length,0);
});

test('NPC chest links, exchange keys and gold-only rewards are validated like regular chests',async()=>{
 const catalogGood=catalog('good');
 catalogGood.items[2]={id:2,name:'NPC Chest'};
 catalogGood.meta.counts.items=2;
 catalogGood.chests.npc=[{i:2,key:1,rolls:[[
  {i:1,n:1,p:80},{gold:[100,200],p:20}
 ]]}];
 catalogGood.chests.masterKey=1;
 assert.doesNotThrow(()=>loader.validate(catalogGood),
  'Gold reward has no item ref; source item/key links are valid');

 const missingNpcShape=structuredClone(catalogGood);
 delete missingNpcShape.chests.npc;
 assert.throws(()=>loader.validate(missingNpcShape),/Неверный формат сундуков/);

 const brokenKey=structuredClone(catalogGood);
 brokenKey.chests.npc[0].key=999;
 assert.throws(()=>loader.validate(brokenKey),/ключ сундука/);

 const brokenReward=structuredClone(catalogGood);
 brokenReward.chests.npc[0].rolls[0][0].i=999;
 assert.throws(()=>loader.validate(brokenReward),/награда сундука/);

 const brokenMaster=structuredClone(catalogGood);
 brokenMaster.chests.masterKey=999;
 assert.throws(()=>loader.validate(brokenMaster),/универсальный ключ/);

 const remote=mockFetch(brokenReward,catalogGood);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:remote.fetcher,strict:true}),/награда сундука/,
  'A broken D1 NPC chest must not be silently accepted as healthy');
 const fallback=mockFetch(brokenReward,catalogGood);
 const result=await loader.load({api:'https://worker.example',fetcher:fallback.fetcher});
 assert.equal(result.source,'local');
 assert.equal(result.data.chests.npc[0].rolls[0][0].i,1);
});

test('D1 rejects inverted and malformed gold intervals before displaying NPC chest',async()=>{
 const good=catalog('verified gold');
 good.items[2]={id:2,name:'NPC Chest'};good.meta.counts.items=2;
 good.chests.npc=[{i:2,key:1,rolls:[[{gold:[60000,100000],p:3}]]}];
 assert.doesNotThrow(()=>loader.validate(good));
 for(const interval of [[100000,60000],[-1,1000],['60000',100000],
  [10000],[1,2,3],[1.5,2],null]){
  const broken=structuredClone(good);broken.chests.npc[0].rolls[0][0].gold=interval;
  assert.throws(()=>loader.validate(broken),/диапазон золота сундука/,
   'Reject invalid source gold values: '+JSON.stringify(interval));
 }
 const both=structuredClone(good);both.chests.npc[0].rolls[0][0].i=1;
 assert.throws(()=>loader.validate(both),/тип награды сундука/);
 const empty=structuredClone(good);empty.chests.npc[0].rolls[0][0]={p:3};
 assert.throws(()=>loader.validate(empty),/тип награды сундука/);
 const broken=structuredClone(good);broken.chests.npc[0].rolls[0][0].gold=[99,1];
 const remote=mockFetch(broken,good);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:remote.fetcher,strict:true}),/диапазон золота сундука/);
 const fallback=mockFetch(broken,good);
 const restored=await loader.load({api:'https://worker.example',fetcher:fallback.fetcher});
 assert.equal(restored.source,'local');
 assert.deepEqual(restored.data.chests.npc[0].rolls[0][0].gold,[60000,100000]);
});

test('D1 rejects duplicate IDs across normal and NPC chest lists before Wiki index overwrites cards',()=>{
 const data=catalog('distinct');
 data.chests.npc=[{i:1,key:1,rolls:[[]]}];
 assert.throws(()=>loader.validate(data),/повторный сундук/);
 data.chests.npc[0].i=2;
 data.items[2]={id:2,name:'NPC Chest'};data.meta.counts.items=2;
 assert.doesNotThrow(()=>loader.validate(data));
 const doubleNpc=structuredClone(data);
 doubleNpc.chests.npc.push({...doubleNpc.chests.npc[0]});
 assert.throws(()=>loader.validate(doubleNpc),/повторный сундук/);
 const brokenGroups=structuredClone(data);
 brokenGroups.chests.npc[0].rolls=[null];
 assert.throws(()=>loader.validate(brokenGroups),/группа наград сундука/);
});

test('duplicate or missing dungeon IDs must not silently replace an Encyclopedia page',async()=>{
 const valid=catalog('valid');
 const extra={id:2,name:'Second dungeon',mobs:[1]};
 valid.instances.push(extra);
 valid.meta.counts.instances=2;
 assert.doesNotThrow(()=>loader.validate(valid));

 const duplicate=structuredClone(valid);
 duplicate.instances[1].id=duplicate.instances[0].id;
 assert.throws(()=>loader.validate(duplicate),/ID подземелья/,
  'A matching count with repeated ID is not a complete catalog');

 const missing=structuredClone(valid);
 delete missing.instances[1].id;
 assert.throws(()=>loader.validate(missing),/ID подземелья/);

 for(const invalid of ['not-a-number',-1,0,1.5,'01']){
  const damaged=structuredClone(valid);
  damaged.instances[1].id=invalid;
  assert.throws(()=>loader.validate(damaged),/ID подземелья/,String(invalid));
 }
 const stringSource=structuredClone(valid);
 stringSource.instances[1].id='2';
 assert.doesNotThrow(()=>loader.validate(stringSource),
  'Numeric string IDs from older JSON object snapshots remain supported');

 const remote=mockFetch(duplicate,valid);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:remote.fetcher,strict:true}),/ID подземелья/);
 const fallback=mockFetch(duplicate,valid);
 const loaded=await loader.load({api:'https://worker.example',fetcher:fallback.fetcher});
 assert.equal(loaded.source,'local');
 assert.deepEqual(loaded.data.instances.map(row=>row.id),[1,2]);
});

test('D1 exchange recipes must have distinct valid IDs even when NPC and item match',async()=>{
 const clean=catalog('same reward');
 // Two recipes for the SAME NPC and item are legitimate when their own IDs
 // differ. Never deduplicate merely because the displayed rewards match.
 clean.trades.trades.push({id:2,i:1,npc:[1],mats:[{i:1,n:2}]});
 clean.meta.counts.trades=2;
 assert.doesNotThrow(()=>loader.validate(clean));

 const duplicate=structuredClone(clean);
 duplicate.trades.trades[1].id=1;
 assert.throws(()=>loader.validate(duplicate),/обмен NPC/);

 for(const invalid of [undefined,null,0,-2,'wrong','01',1.5]){
  const broken=structuredClone(clean);
  if(invalid===undefined)delete broken.trades.trades[1].id;
  else broken.trades.trades[1].id=invalid;
  assert.throws(()=>loader.validate(broken),/обмен NPC/,String(invalid));
 }
 const legacy=structuredClone(clean);
 legacy.trades.trades[1].id='2';
 assert.doesNotThrow(()=>loader.validate(legacy),
  'Valid numeric recipe IDs serialized as strings remain supported');

 const badRemote=mockFetch(duplicate,clean);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:badRemote.fetcher,strict:true}),/обмен NPC/);
 const backup=mockFetch(duplicate,clean);
 const result=await loader.load({api:'https://worker.example',fetcher:backup.fetcher});
 assert.equal(result.source,'local');
 assert.equal(result.data.trades.trades.length,2);
 assert.deepEqual(result.data.trades.trades.map(row=>row.id),[1,2]);
});


test('keyed game records cannot impersonate a different item, skill, Soul or monster',async()=>{
 const full=catalog('source'),safe=catalog('safe archive');
 const kinds=['items','monsters','skills','souls'];
 assert.doesNotThrow(()=>loader.validate(full));
 for(const kind of kinds){
  const record=structuredClone(full),first=record[kind][1];
  record[kind][1]={...first,id:999};
  assert.throws(()=>loader.validate(record),/идентификатор записи/,kind);
  const remote=mockFetch(record,safe);
  await assert.rejects(loader.load({api:'https://worker.example',
   fetcher:remote.fetcher,strict:true}),/идентификатор записи/,kind);
  const fallback=await loader.load({api:'https://worker.example',
   fetcher:remote.fetcher});
  assert.equal(fallback.source,'local',kind);
  assert.equal(fallback.data[kind][1].id,1,
   'A damaged D1 key must not poison the archive-backed Wiki: '+kind);
 }
});

test('invalid or object-shaped keyed entries fail without breaking historical key-only rows',()=>{
 const base=catalog('source');
 for(const kind of ['items','monsters','skills','souls']){
  const nullEntry=structuredClone(base);nullEntry[kind][1]=null;
  assert.throws(()=>loader.validate(nullEntry),/идентификатор записи/,kind);
  const wrongId=structuredClone(base);wrongId[kind][1].id=null;
  assert.throws(()=>loader.validate(wrongId),/идентификатор записи/,kind);
  const numericString=structuredClone(base);numericString[kind][1].id='1';
  assert.doesNotThrow(()=>loader.validate(numericString),
   'Older JSON may contain an equivalent string ID: '+kind);
  const keyOnly=structuredClone(base);delete keyOnly[kind][1].id;
  assert.doesNotThrow(()=>loader.validate(keyOnly),
   'A legacy keyed record may omit redundant id: '+kind);
 }
});


test('all 457 source reward rows retain valid chances without rewriting game probabilities',()=>{
 const chests=JSON.parse(readFileSync(new URL('../data/catalog-history/pre-2026-11-15/chests.json',import.meta.url),'utf8'));
 const rows=[...chests.boxes,...chests.npc].flatMap(box=>box.rolls.flat());
 assert.equal(rows.length,457);
 assert.equal(rows.filter(row=>typeof row.p==='number'&&
  Number.isFinite(row.p)&&row.p>=0&&row.p<=100).length,rows.length);
 const data={};
 for(const key of loader.keys)data[key]=JSON.parse(readFileSync(
  new URL('../data/catalog-history/pre-2026-11-15/'+key+'.json',import.meta.url),'utf8'));
 const before=JSON.stringify(chests);
 assert.doesNotThrow(()=>loader.validate(data));
 assert.equal(JSON.stringify(chests),before,'Validation must not change original chances');
});

test('D1 chest item and gold reward chances fail closed for invalid published values',async()=>{
 const good=catalog('good');
 good.chests.boxes[0].rolls=[[{i:1,n:2,p:14.29,plus:3,soul:2}]];
 good.items[2]={id:2,name:'NPC Chest'};good.meta.counts.items=2;
 good.chests.npc=[{i:2,key:1,rolls:[[{gold:[60000,100000],p:3}]]}];
 assert.doesNotThrow(()=>loader.validate(good));
 const cases=[
  ['chance below zero',c=>{c.chests.boxes[0].rolls[0][0].p=-0.1},/шанс награды/],
  ['chance above 100',c=>{c.chests.boxes[0].rolls[0][0].p=100.01},/шанс награды/],
  ['chance string',c=>{c.chests.boxes[0].rolls[0][0].p='100'},/шанс награды/],
  ['chance Infinity',c=>{c.chests.boxes[0].rolls[0][0].p=Infinity},/шанс награды/],
  ['gold chance invalid',c=>{c.chests.npc[0].rolls[0][0].p=103},/шанс награды/],
  ['item quantity zero',c=>{c.chests.boxes[0].rolls[0][0].n=0},/количество награды/],
  ['item quantity string',c=>{c.chests.boxes[0].rolls[0][0].n='2'},/количество награды/],
  ['item quantity oversized',c=>{c.chests.boxes[0].rolls[0][0].n=1000000},/количество награды/],
  ['negative item grade',c=>{c.chests.boxes[0].rolls[0][0].plus=-1},/заточка награды/],
  ['invalid item Soul sockets',c=>{c.chests.boxes[0].rolls[0][0].soul=4},/слоты душ/],
  ['gold reward with fabricated quantity',c=>{c.chests.npc[0].rolls[0][0].n=1},/структура золотой/]
 ];
 for(const [label,corrupt,reason] of cases){
  const bad=structuredClone(good);corrupt(bad);
  assert.throws(()=>loader.validate(bad),reason,label);
 }
 const remote=structuredClone(good);
 remote.chests.npc[0].rolls[0][0].p=102;
 const fetcher=mockFetch(remote,good);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:fetcher.fetcher,strict:true}),/шанс награды/);
 const fallback=await loader.load({api:'https://worker.example',fetcher:fetcher.fetcher});
 assert.equal(fallback.source,'local');
 assert.equal(fallback.data.chests.npc[0].rolls[0][0].p,3,
  'An invalid D1 probability cannot replace an archived game chance');
});

test('missing chance remains unspecified rather than becoming invented 0 or 100',()=>{
 const value=catalog();
 value.chests.boxes[0].rolls=[[{i:1,n:1,p:null},{i:1,n:1}]];
 assert.doesNotThrow(()=>loader.validate(value));
 assert.equal(value.chests.boxes[0].rolls[0][0].p,null);
 assert.equal(Object.hasOwn(value.chests.boxes[0].rolls[0][1],'p'),false);
});


test('current 1288 monster drops retain valid source chances and referenced Souls',()=>{
 const drops=JSON.parse(readFileSync(new URL('../data/catalog-history/pre-2026-11-15/drops.json',import.meta.url),'utf8'));
 const souls=JSON.parse(readFileSync(new URL('../data/catalog-history/pre-2026-11-15/souls.json',import.meta.url),'utf8'));
 const rows=Object.values(drops).flatMap(g=>[...(g.d||[]),...(g.s||[])]);
 const pairs=rows.flatMap(row=>row.souls||[]);
 assert.equal(rows.length,1288);
 assert.equal(rows.filter(row=>Number.isFinite(row.p)&&row.p>=0&&row.p<=100).length,
  rows.length,'No source probabilities are modified or invented');
 assert.equal(pairs.length,4);
 assert.equal(pairs.filter(([id])=>Object.hasOwn(souls,String(id))).length,pairs.length);
 const data={};
 for(const key of loader.keys)data[key]=JSON.parse(readFileSync(
  new URL('../data/catalog-history/pre-2026-11-15/'+key+'.json',import.meta.url),'utf8'));
 const before=JSON.stringify(data.drops);
 assert.doesNotThrow(()=>loader.validate(data));
 assert.equal(JSON.stringify(data.drops),before);
});

test('malformed monster drop chances, quantities and Soul links reject the D1 snapshot',async()=>{
 const good=catalog('monster source');
 good.drops[1]={d:[{i:1,p:12.5,n:2,slotAdd:1,lo:0,hi:1,
  souls:[[1,25]]}],s:[]};
 assert.doesNotThrow(()=>loader.validate(good));
 const cases=[
  ['missing item',c=>{c.drops[1].d[0].i=999},/предмет добычи/],
  ['missing item field',c=>{delete c.drops[1].d[0].i},/предмет добычи/],
  ['negative chance',c=>{c.drops[1].d[0].p=-0.5},/шанс добычи/],
  ['chance above 100',c=>{c.drops[1].d[0].p=100.1},/шанс добычи/],
  ['chance string',c=>{c.drops[1].d[0].p='50'},/шанс добычи/],
  ['chance Infinity',c=>{c.drops[1].d[0].p=Infinity},/шанс добычи/],
  ['quantity zero',c=>{c.drops[1].d[0].n=0},/количество добычи/],
  ['quantity string',c=>{c.drops[1].d[0].n='3'},/количество добычи/],
  ['Soul slot excess',c=>{c.drops[1].d[0].slotAdd=4},/слоты душ добычи/],
  ['negative lower grade',c=>{c.drops[1].d[0].lo=-1},/границы улучшения/],
  ['oversized higher grade',c=>{c.drops[1].d[0].hi=1001},/границы улучшения/],
  ['Soul set as string',c=>{c.drops[1].d[0].souls='1'},/список душ добычи/],
  ['unknown Soul ID',c=>{c.drops[1].d[0].souls=[[999,20]]},/душа добычи/],
  ['invalid Soul chance',c=>{c.drops[1].d[0].souls=[[1,101]]},/душа добычи/]
 ];
 for(const [name,damage,reason] of cases){
  const broken=structuredClone(good);damage(broken);
  assert.throws(()=>loader.validate(broken),reason,name);
 }
 const damaged=structuredClone(good);
 damaged.drops[1].d[0].p=-1;
 const remote=mockFetch(damaged,good);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:remote.fetcher,strict:true}),/шанс добычи/);
 const fallback=await loader.load({api:'https://worker.example',fetcher:remote.fetcher});
 assert.equal(fallback.source,'local');
 assert.equal(fallback.data.drops[1].d[0].p,12.5);
 assert.equal(fallback.data.drops[1].d[0].souls[0][0],1);
});

test('absent chance remains unspecified, never fabricated as zero',()=>{
 const value=catalog();
 value.drops[1]={d:[{i:1,p:null},{i:1}],s:[]};
 assert.doesNotThrow(()=>loader.validate(value));
 assert.equal(value.drops[1].d[0].p,null);
 assert.equal(Object.hasOwn(value.drops[1].d[1],'p'),false);
});


test('all current 485 zone-drop groups and 1445 item references validate without mutation',()=>{
 const table=JSON.parse(readFileSync(new URL('../data/catalog-history/pre-2026-11-15/tables.json',import.meta.url),'utf8'));
 const groups=table.zoneDrops.flatMap(zone=>zone.rows);
 const rows=groups.flatMap(group=>group.items);
 assert.equal(groups.length,485);
 assert.equal(rows.length,1445);
 assert.equal(groups.filter(group=>Number.isFinite(group.base)&&
  Number.isFinite(group.perMember)&&group.base>=0&&group.perMember>=0&&
  group.base<=100&&group.perMember<=100).length,groups.length);
 const before=JSON.stringify(table.zoneDrops);
 const data={};
 for(const key of loader.keys)data[key]=JSON.parse(readFileSync(
  new URL('../data/catalog-history/pre-2026-11-15/'+key+'.json',import.meta.url),'utf8'));
 assert.doesNotThrow(()=>loader.validate(data));
 assert.equal(JSON.stringify(data.tables.zoneDrops),before);
});

test('zone-drop probabilities and upgrade ranges cannot impersonate valid D1 data',async()=>{
 const value=catalog('zone');
 value.tables.zoneDrops=[{map:1,rows:[{
  base:2.5,perMember:0.1,kind:'csv',items:[{i:1,lo:0,hi:3}]
 }]}];
 assert.doesNotThrow(()=>loader.validate(value));
 const cases=[
  ['negative base',c=>{c.tables.zoneDrops[0].rows[0].base=-2},/вероятность добычи локации/],
  ['base over 100',c=>{c.tables.zoneDrops[0].rows[0].base=101},/вероятность добычи локации/],
  ['base as a string',c=>{c.tables.zoneDrops[0].rows[0].base='2.5'},/вероятность добычи локации/],
  ['per-member Infinity',c=>{c.tables.zoneDrops[0].rows[0].perMember=Infinity},/вероятность добычи локации/],
  ['negative per member',c=>{c.tables.zoneDrops[0].rows[0].perMember=-0.5},/вероятность добычи локации/],
  ['missing item ID',c=>{delete c.tables.zoneDrops[0].rows[0].items[0].i},/награда добычи локации/],
  ['unknown item',c=>{c.tables.zoneDrops[0].rows[0].items[0].i=999},/награда добычи локации/],
  ['negative lower upgrade',c=>{c.tables.zoneDrops[0].rows[0].items[0].lo=-1},/улучшение награды/],
  ['upper upgrade string',c=>{c.tables.zoneDrops[0].rows[0].items[0].hi='3'},/улучшение награды/],
  ['reversed upgrade bounds',c=>{c.tables.zoneDrops[0].rows[0].items[0].lo=4},/диапазон улучшения/]
 ];
 for(const [label,damage,reason] of cases){
  const bad=structuredClone(value);damage(bad);
  assert.throws(()=>loader.validate(bad),reason,label);
 }
 const remote=structuredClone(value);
 remote.tables.zoneDrops[0].rows[0].base=-10;
 const mock=mockFetch(remote,value);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:mock.fetcher,strict:true}),/вероятность добычи локации/);
 const safe=await loader.load({api:'https://worker.example',fetcher:mock.fetcher});
 assert.equal(safe.source,'local');
 assert.equal(safe.data.tables.zoneDrops[0].rows[0].base,2.5);
 assert.deepEqual(safe.data.tables.zoneDrops[0].rows[0].items,[{i:1,lo:0,hi:3}]);
});

test('historical zone groups with omitted optional rates stay compatible',()=>{
 const data=catalog();
 data.tables.zoneDrops=[{map:1,rows:[{items:[{i:1}]}]}];
 assert.doesNotThrow(()=>loader.validate(data));
 assert.equal(data.tables.zoneDrops[0].rows[0].base,undefined);
});


test('all 236 current NPC trades, 339 ingredients and 48 exchange limits validate intact',()=>{
 const trades=JSON.parse(readFileSync(new URL('../data/catalog-history/pre-2026-11-15/trades.json',import.meta.url),'utf8'));
 const rows=trades.trades,materials=rows.flatMap(row=>row.mats||[]);
 const limits=rows.filter(row=>row.limit!=null);
 assert.equal(rows.length,236);
 assert.equal(materials.length,339);
 assert.equal(limits.length,48);
 assert.equal(rows.filter(row=>['exp','gold','honor'].every(key=>
  Number.isSafeInteger(row[key])&&row[key]>=0)).length,rows.length);
 assert.equal(materials.filter(row=>Number.isSafeInteger(row.n)&&row.n>=1).length,
  materials.length);
 assert.equal(limits.filter(row=>Number.isSafeInteger(row.limit.n)&&
  row.limit.n>=1&&['daily','weekly','lifetime'].includes(row.limit.period)).length,
  limits.length);
 const data={};
 for(const key of loader.keys)data[key]=JSON.parse(readFileSync(
  new URL('../data/catalog-history/pre-2026-11-15/'+key+'.json',import.meta.url),'utf8'));
 const original=JSON.stringify(data.trades);
 assert.doesNotThrow(()=>loader.validate(data));
 assert.equal(JSON.stringify(data.trades),original);
});

test('malformed NPC trade requirements reject D1 atomically before showing false costs',async()=>{
 const good=catalog('trade source');
 good.trades.trades[0]={id:1,i:1,npc:[1],exp:0,gold:1200,honor:50,
  mats:[{i:1,n:3}],limit:{n:2,period:'weekly'}};
 assert.doesNotThrow(()=>loader.validate(good));
 const cases=[
  ['negative gold',c=>{c.trades.trades[0].gold=-1},/стоимость обмена/],
  ['fractional gold',c=>{c.trades.trades[0].gold=3.14},/стоимость обмена/],
  ['string gold',c=>{c.trades.trades[0].gold='1200'},/стоимость обмена/],
  ['Infinity honor',c=>{c.trades.trades[0].honor=Infinity},/стоимость обмена/],
  ['negative exp',c=>{c.trades.trades[0].exp=-2},/стоимость обмена/],
  ['bad ingredient quantity',c=>{c.trades.trades[0].mats[0].n=0},/количество материала/],
  ['fractional ingredient',c=>{c.trades.trades[0].mats[0].n=2.5},/количество материала/],
  ['string ingredient',c=>{c.trades.trades[0].mats[0].n='3'},/количество материала/],
  ['missing ingredient ID',c=>{delete c.trades.trades[0].mats[0].i},/материал обмена/],
  ['negative limit',c=>{c.trades.trades[0].limit.n=-2},/ограничение обмена/],
  ['limit quantity string',c=>{c.trades.trades[0].limit.n='2'},/ограничение обмена/],
  ['unsupported reset period',c=>{c.trades.trades[0].limit.period='unknown'},/ограничение обмена/],
  ['limit set to string',c=>{c.trades.trades[0].limit='weekly'},/ограничение обмена/]
 ];
 for(const [name,change,reason] of cases){
  const damaged=structuredClone(good);
  change(damaged);
  assert.throws(()=>loader.validate(damaged),reason,name);
 }
 const damaged=structuredClone(good);
 damaged.trades.trades[0].mats[0].n=-3;
 const remote=mockFetch(damaged,good);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:remote.fetcher,strict:true}),/количество материала/);
 const loaded=await loader.load({api:'https://worker.example',fetcher:remote.fetcher});
 assert.equal(loaded.source,'local');
 assert.equal(loaded.data.trades.trades[0].mats[0].n,3);
 assert.equal(loaded.data.trades.trades[0].gold,1200);
 assert.equal(loaded.data.trades.trades[0].limit.period,'weekly');
});

test('omitted optional legacy trade charges are not invented as zero',()=>{
 const data=catalog();
 assert.doesNotThrow(()=>loader.validate(data));
 const recipe=data.trades.trades[0];
 for(const field of ['exp','gold','honor','limit'])
  assert.equal(Object.hasOwn(recipe,field),false);
});


test('current 569 OS skills keep their source costs, AoE and 179 mastery requirements',()=>{
 const skills=JSON.parse(readFileSync(new URL('../data/catalog-history/pre-2026-11-15/skills.json',import.meta.url),'utf8'));
 const rows=Object.values(skills),reqs=rows.flatMap(row=>row.reqs||[]);
 const prerequisites=rows.filter(row=>row.prereq!=null);
 assert.equal(rows.length,569);
 assert.equal(reqs.length,179);
 assert.equal(prerequisites.length,29);
 assert.equal(rows.filter(row=>Number.isFinite(row.mana)&&row.mana>=0&&
  Number.isFinite(row.cooldown)&&row.cooldown>=0&&
  Number.isFinite(row.cast)&&row.cast>=0&&
  Number.isSafeInteger(row.charLevel)&&row.charLevel>=0&&
  Array.isArray(row.aoe)&&row.aoe.length===2).length,rows.length);
 const original=JSON.stringify(skills);
 const data={};
 for(const key of loader.keys)data[key]=JSON.parse(readFileSync(
  new URL('../data/catalog-history/pre-2026-11-15/'+key+'.json',import.meta.url),'utf8'));
 assert.doesNotThrow(()=>loader.validate(data));
 assert.equal(JSON.stringify(data.skills),original);
});

test('invalid D1 skill thresholds, costs and prerequisites fail closed',async()=>{
 const good=catalog('skill');
 Object.assign(good.skills[1],{mana:5,cast:0,cooldown:10,motion:1,
  range:2500,reqLevel:5,charLevel:10,learnable:false,
  rangeFromWeapon:false,aoe:[0,0],prereq:0,
  reqs:[{branch:'race',amount:10}]});
 assert.doesNotThrow(()=>loader.validate(good));
 const cases=[
  ['missing name',d=>{d.skills[1].name=''},/название умения/],
  ['negative mana',d=>{d.skills[1].mana=-5},/числовые параметры умения/],
  ['non-numeric mana',d=>{d.skills[1].mana='5'},/числовые параметры умения/],
  ['infinite cooldown',d=>{d.skills[1].cooldown=Infinity},/числовые параметры умения/],
  ['negative cast',d=>{d.skills[1].cast=-2},/числовые параметры умения/],
  ['negative range',d=>{d.skills[1].range=-1},/числовые параметры умения/],
  ['fractional level',d=>{d.skills[1].charLevel=10.5},/порог уровня умения/],
  ['negative required level',d=>{d.skills[1].reqLevel=-1},/порог уровня умения/],
  ['string learnable',d=>{d.skills[1].learnable='true'},/тип свойства умения/],
  ['string rangeFromWeapon',d=>{d.skills[1].rangeFromWeapon='false'},/тип свойства умения/],
  ['AoE string',d=>{d.skills[1].aoe='0,0'},/область действия/],
  ['negative AoE',d=>{d.skills[1].aoe=[0,-1]},/область действия/],
  ['unknown prerequisite',d=>{d.skills[1].prereq=999},/предыдущее умение/],
  ['prerequisite string',d=>{d.skills[1].prereq='1'},/предыдущее умение/],
  ['required branches as string',d=>{d.skills[1].reqs='race'},/требования ветки/],
  ['unknown skill branch',d=>{d.skills[1].reqs[0].branch='unknown'},/требования ветки/],
  ['fractional mastery points',d=>{d.skills[1].reqs[0].amount=1.5},/требования ветки/]
 ];
 for(const [name,change,reason] of cases){
  const corrupted=structuredClone(good);
  change(corrupted);
  assert.throws(()=>loader.validate(corrupted),reason,name);
 }
 const bad=structuredClone(good);bad.skills[1].mana=-1;
 const fetch=mockFetch(bad,good);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:fetch.fetcher,strict:true}),/числовые параметры умения/);
 const fallback=await loader.load({api:'https://worker.example',fetcher:fetch.fetcher});
 assert.equal(fallback.source,'local');
 assert.equal(fallback.data.skills[1].mana,5);
 assert.equal(fallback.data.skills[1].reqs[0].amount,10);
});

test('older skill records with unspecified optional costs remain valid',()=>{
 const good=catalog('legacy skills');
 assert.doesNotThrow(()=>loader.validate(good));
 assert.equal(Object.hasOwn(good.skills[1],'mana'),false);
 assert.equal(Object.hasOwn(good.skills[1],'charLevel'),false);
});


test('all 702 live-source monster stats preserve legitimate negative resistances',()=>{
 const monsters=JSON.parse(readFileSync(new URL('../data/catalog-history/pre-2026-11-15/monsters.json',import.meta.url),'utf8'));
 const rows=Object.values(monsters);
 assert.equal(rows.length,702);
 assert.equal(rows.filter(row=>Number.isSafeInteger(row.life)&&row.life>0&&
  Number.isSafeInteger(row.level)&&row.level>=0).length,702);
 assert.ok(rows.some(row=>Object.values(row.resists).some(value=>value<0)),
  'Game-source weaknesses must not be treated as invalid resistance data');
 const before=JSON.stringify(monsters);
 const data={};
 for(const key of loader.keys)data[key]=JSON.parse(readFileSync(
  new URL('../data/catalog-history/pre-2026-11-15/'+key+'.json',import.meta.url),'utf8'));
 assert.doesNotThrow(()=>loader.validate(data));
 assert.equal(JSON.stringify(data.monsters),before);
});

test('corrupt D1 monster HP, defense and resistance values reject the complete snapshot',async()=>{
 const good=catalog('monsters source');
 Object.assign(good.monsters[1],{life:1250,ac:12,vit:8,str:7,agi:6,
  dex:5,spi:4,int:3,warding:13,magicProtection:25,
  resists:{physical:0,fire:-25,cold:25,magic:50},lvMod:0});
 assert.doesNotThrow(()=>loader.validate(good));
 const failures=[
  ['name missing',d=>{d.monsters[1].name=''},/название монстра/],
  ['life zero',d=>{d.monsters[1].life=0},/характеристики монстра/],
  ['life negative',d=>{d.monsters[1].life=-10},/характеристики монстра/],
  ['life string',d=>{d.monsters[1].life='1250'},/характеристики монстра/],
  ['life Infinity',d=>{d.monsters[1].life=Infinity},/характеристики монстра/],
  ['level fractional',d=>{d.monsters[1].level=1.5},/характеристики монстра/],
  ['negative armor',d=>{d.monsters[1].ac=-2},/характеристики монстра/],
  ['non-numeric vit',d=>{d.monsters[1].vit='8'},/характеристики монстра/],
  ['invalid magic defense',d=>{d.monsters[1].magicProtection=NaN},/характеристики монстра/],
  ['lvMod string',d=>{d.monsters[1].lvMod='0'},/модификация уровня/],
  ['resistances as list',d=>{d.monsters[1].resists=[0,25]},/сопротивления монстра/],
  ['resistances as text',d=>{d.monsters[1].resists='fire:25'},/сопротивления монстра/],
  ['unknown element',d=>{d.monsters[1].resists.unverified=10},/сопротивления монстра/],
  ['string resist',d=>{d.monsters[1].resists.fire='-25'},/сопротивления монстра/],
  ['oversized resist',d=>{d.monsters[1].resists.magic=1001},/сопротивления монстра/]
 ];
 for(const [name,damage,reason] of failures){
  const corrupted=structuredClone(good);damage(corrupted);
  assert.throws(()=>loader.validate(corrupted),reason,name);
 }
 const damaged=structuredClone(good);damaged.monsters[1].life=-500;
 const mock=mockFetch(damaged,good);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:mock.fetcher,strict:true}),/характеристики монстра/);
 const fallback=await loader.load({api:'https://worker.example',fetcher:mock.fetcher});
 assert.equal(fallback.source,'local');
 assert.equal(fallback.data.monsters[1].life,1250);
 assert.equal(fallback.data.monsters[1].resists.fire,-25);
});

test('unknown optional monster fields remain absent, not fabricated as zeros',()=>{
 const d=catalog();
 delete d.monsters[1].level;
 assert.doesNotThrow(()=>loader.validate(d));
 assert.equal(Object.hasOwn(d.monsters[1],'life'),false);
 assert.equal(Object.hasOwn(d.monsters[1],'level'),false);
});


test('all 1116 source items have safe stats and Soul defaults without mutation',()=>{
 const items=JSON.parse(readFileSync(new URL('../data/catalog-history/pre-2026-11-15/items.json',import.meta.url),'utf8'));
 const rows=Object.values(items);
 assert.equal(rows.length,1116);
 assert.equal(rows.filter(item=>Number.isSafeInteger(item.soulslot)&&
  item.soulslot>=0&&item.soulslot<=3).length,rows.length);
 assert.equal(items[13041].soulslot,1,'The generic Iron Leggings remains one socket');
 assert.equal(items[21001].soulslot,0,'The generic Belt remains zero sockets');
 assert.equal(rows.filter(row=>typeof row.name==='string'&&row.name.trim()).length,
  rows.length);
 const before=JSON.stringify(items);
 const data={};
 for(const key of loader.keys)data[key]=JSON.parse(readFileSync(
  new URL('../data/catalog-history/pre-2026-11-15/'+key+'.json',import.meta.url),'utf8'));
 assert.doesNotThrow(()=>loader.validate(data));
 assert.equal(JSON.stringify(data.items),before,
  'Reject malformed remote data, never rewrite source equipment definitions');
});

test('bad D1 equipment stats and Soul capacities fail before the player equips them',async()=>{
 const good=catalog('item');
 Object.assign(good.items[1],{kind:'ARMOR',slot:'legs',soulslot:1,
  AC:12,PEN:0,W:10,atkspeed:50,block:5,level:1,plus:0,range:200,
  twoHanded:false,unobtainable:false,classes:{WARRIOR:1},effects:[]});
 assert.doesNotThrow(()=>loader.validate(good));
 const cases=[
  ['missing name',c=>{c.items[1].name=''},/название или тип предмета/],
  ['empty type',c=>{c.items[1].kind=''},/название или тип предмета/],
  ['invalid slot',c=>{c.items[1].slot=7},/слот предмета/],
  ['Soul slots as text',c=>{c.items[1].soulslot='2'},/вместимость душ предмета/],
  ['Soul slots excess',c=>{c.items[1].soulslot=4},/вместимость душ предмета/],
  ['negative Souls',c=>{c.items[1].soulslot=-1},/вместимость душ предмета/],
  ['fractional Souls',c=>{c.items[1].soulslot=1.5},/вместимость душ предмета/],
  ['negative armor',c=>{c.items[1].AC=-1},/числовые характеристики предмета/],
  ['attack as string',c=>{c.items[1].W='10'},/числовые характеристики предмета/],
  ['penetration Infinity',c=>{c.items[1].PEN=Infinity},/числовые характеристики предмета/],
  ['range negative',c=>{c.items[1].range=-200},/числовые характеристики предмета/],
  ['invalid level',c=>{c.items[1].level=0},/числовые характеристики предмета/],
  ['refinement fraction',c=>{c.items[1].plus=2.3},/числовые характеристики предмета/],
  ['two-handed not boolean',c=>{c.items[1].twoHanded='true'},/флаг предмета/],
  ['unobtainable not boolean',c=>{c.items[1].unobtainable=1},/флаг предмета/],
  ['class list instead of record',c=>{c.items[1].classes=['WARRIOR']},/ограничения профессий предмета/],
  ['effects as object',c=>{c.items[1].effects={}},/эффекты предмета/]
 ];
 for(const [label,damage,reason] of cases){
  const broken=structuredClone(good);damage(broken);
  assert.throws(()=>loader.validate(broken),reason,label);
 }
 const damaged=structuredClone(good);
 damaged.items[1].soulslot=99;
 const remote=mockFetch(damaged,good);
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:remote.fetcher,strict:true}),/вместимость душ предмета/);
 const fallback=await loader.load({api:'https://worker.example',fetcher:remote.fetcher});
 assert.equal(fallback.source,'local');
 assert.equal(fallback.data.items[1].soulslot,1);
 assert.equal(fallback.data.items[1].AC,12);
});

test('missing optional legacy equipment fields do not get invented on validation',()=>{
 const data=catalog();
 assert.doesNotThrow(()=>loader.validate(data));
 assert.equal(Object.hasOwn(data.items[1],'soulslot'),false);
 assert.equal(Object.hasOwn(data.items[1],'AC'),false);
 assert.equal(Object.hasOwn(data.items[1],'effects'),false);
});

test('public Wiki cancels sibling catalog GETs as soon as one source fails',async()=>{
 const liveSource=readFileSync(new URL('../pandora-studio-live-read.js',import.meta.url),'utf8');
 const publicRoot={location:{hostname:'bonaqu.github.io'}};
 Function('window',liveSource)(publicRoot);
 Function('window',source)(publicRoot);
 const started=[],cancelled=[];
 const fetcher=async(url,{signal})=>{
  const key=url.split('/').at(-1).replace('.json','');
  started.push(key);
  if(key==='meta')return {ok:true,status:200,headers:{get:name=>
   name==='x-ps-catalog'?'archive':name==='x-ps-catalog-snapshot'?'snapshot-a':null},
   json:async()=>{throw Error('Untrusted JSON must not be parsed')}};
  return new Promise((resolve,reject)=>{
   signal.addEventListener('abort',()=>{
    cancelled.push(key);reject(signal.reason||Error('Cancelled'));
   },{once:true});
  });
 };
 await assert.rejects(publicRoot.PandoraWikiCatalog.load({
  api:'https://worker.example',fetcher,strict:true
 }),/не подтвердил источник D1: meta/);
 assert.deepEqual(started,loader.keys.slice(0,3),
  'A broken dataset must not cause a fourth D1 request');
 assert.deepEqual(cancelled.sort(),['items','monsters']);
});

test('public Wiki rejects conflicting D1 snapshot headers before parsing unrelated records',async()=>{
 const liveSource=readFileSync(new URL('../pandora-studio-live-read.js',import.meta.url),'utf8');
 const publicRoot={location:{hostname:'bonaqu.github.io'}};
 Function('window',liveSource)(publicRoot);
 Function('window',source)(publicRoot);
 const started=[],cancelled=[];
 const fetcher=async(url,{signal})=>{
  const key=url.split('/').at(-1).replace('.json','');
  started.push(key);
  if(key==='meta'||key==='items')return {
   ok:true,status:200,
   headers:{get:name=>name==='x-ps-catalog'?'d1':
    name==='x-ps-catalog-snapshot'?(key==='meta'?'snapshot-a':'snapshot-b'):null},
   json:async()=>catalog('source')[key]
  };
  return new Promise((resolve,reject)=>{
   signal.addEventListener('abort',()=>{
    cancelled.push(key);reject(signal.reason||Error('Cancelled'));
   },{once:true});
  });
 };
 await assert.rejects(publicRoot.PandoraWikiCatalog.load({
  api:'https://worker.example',fetcher,strict:true
 }),/версия опубликованного каталога изменилась/);
 assert.ok(started.length<loader.keys.length,
  'Mismatched D1 versions must stop the remainder of the catalog');
 assert.ok(cancelled.length>=1,
  'Any other already-started Wiki dataset must receive cancellation');
});

test('superseding an in-flight public Wiki load aborts its GETs without archived fallback',async()=>{
 const liveSource=readFileSync(new URL('../pandora-studio-live-read.js',import.meta.url),'utf8');
 const publicRoot={location:{hostname:'bonaqu.github.io'}};
 Function('window',liveSource)(publicRoot);
 Function('window',source)(publicRoot);
 const controller=new AbortController(),started=[],cancelled=[];
 let allThree;
 const three=new Promise(resolve=>{allThree=resolve});
 const job=publicRoot.PandoraWikiCatalog.load({
  api:'https://worker.example',strict:true,signal:controller.signal,
  fetcher:async(url,{signal})=>{
   started.push(url);
   if(started.length===3)allThree();
   return new Promise(resolve=>signal.addEventListener('abort',()=>{
    cancelled.push(url);resolve({ok:false,status:503});
   },{once:true}));
  }
 });
 await three;
 controller.abort(Error('New Wiki generation published'));
 await assert.rejects(job,/New Wiki generation published/);
 assert.equal(started.length,3,'No fourth request from stale Wiki generation');
 assert.equal(cancelled.length,3,'All active D1 reads receive cancellation');
 assert.ok(started.every(url=>url.includes('/api/catalog/')),
  'Cancellation must never turn on local fallback for public users');
});

test('Wiki reuses six previously validated D1 datasets and checks the six missing ones',async()=>{
 const remote=catalog('active hero snapshot'),local=catalog('old archive');
 // The initial Hero has already validated the canonical combat/source tables.
 remote.tables={...JSON.parse(readFileSync(
  new URL('../data/os/tables.json',import.meta.url),'utf8')),zoneDrops:[]};
 // The tiny fixture has one map; retain real progression/refinement tables
 // without importing unrelated full-game map/monster drop references.
 const seedKeys=['meta','items','skills','souls','racialPassives','tables'];
 const verified={snapshot:'snapshot-a',data:Object.fromEntries(
  seedKeys.map(key=>[key,remote[key]]))};
 const mock=mockFetch(remote,local);
 const loaded=await loader.load({
  api:'https://worker.example',fetcher:mock.fetcher,strict:true,verified
 });
 assert.equal(loaded.source,'d1');
 assert.equal(loaded.snapshot,'snapshot-a');
 assert.deepEqual(loaded.data.items,remote.items);
 assert.deepEqual(loaded.data.skills,remote.skills);
 assert.deepEqual(mock.paths.map(url=>url.split('/').at(-1)).sort(),
  loader.keys.filter(key=>!seedKeys.includes(key))
   .map(key=>key+'.json').sort(),
  'Opening the Wiki must only fetch datasets absent from the verified Hero');
 // A render/index operation must not alter the base Hero records in place.
 assert.equal(verified.data.items,remote.items);
 assert.equal(remote.items[1].name,'active hero snapshot');
});

test('Wiki rejects cross-snapshot results or invalid seeds without mixing archive records',async()=>{
 const remote=catalog('hero data'),local=catalog('old archive');
 remote.tables={...JSON.parse(readFileSync(
  new URL('../data/os/tables.json',import.meta.url),'utf8')),zoneDrops:[]};
 // The tiny fixture has one map; retain real progression/refinement tables
 // without importing unrelated full-game map/monster drop references.
 const seedKeys=['meta','items','skills','souls','racialPassives','tables'];
 const makeSeed=()=>({snapshot:'snapshot-a',data:Object.fromEntries(
  seedKeys.map(key=>[key,remote[key]]))});
 const mismatch=mockFetch(remote,local,{
  snapshots:{monsters:'snapshot-b'}
 });
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:mismatch.fetcher,strict:true,verified:makeSeed()}),
  /версия опубликованного каталога изменилась/);
 assert.ok(mismatch.paths.length<=6,
  'A mismatch cannot start downloads for all 12 datasets');

 const malformed=makeSeed();delete malformed.data.items;
 let calls=0;
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:async()=>{calls++;throw Error('Unexpected network')},
  strict:true,verified:malformed}),/Не подтверждён снимок каталога D1/);
 assert.equal(calls,0,'Malformed seed must fail before any new GET');

 const incomplete=makeSeed();incomplete.data.meta={...incomplete.data.meta,
  counts:{...incomplete.data.meta.counts,items:1000}};
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:async()=>{calls++;throw Error('Unexpected network')},
  strict:true,verified:incomplete}),/Неполный ранее проверенный набор D1: items/);
 assert.equal(calls,0,'Incomplete seed must not be accepted as an active Hero snapshot');

 const forbidden=makeSeed();
 await assert.rejects(loader.load({api:'https://worker.example',
  fetcher:async()=>{calls++;throw Error('Unexpected network')},
  strict:true,preferLocal:true,verified:forbidden
 }),/Не подтверждён снимок каталога D1/);
 assert.equal(calls,0,'An archived fixture may not masquerade as verified D1');
});

test('public D1 Wiki rejects stalled fetch and JSON adapters within the dataset deadline',async()=>{
 const publicHost={location:{hostname:'bonaqu.github.io'}};
 Function('window',source)(publicHost);
 const wiki=publicHost.PandoraWikiCatalog;
 for(const stalled of ['fetch','json']){
  const normal=mockFetch(catalog('online'),catalog('archive'));
  const visited=[];
  const fetcher=async(url,options)=>{
   visited.push(url);
   if(url.endsWith('/meta.json')){
    if(stalled==='fetch')return new Promise(()=>{});
    const response=await normal.fetcher(url,options);
    return {...response,json:()=>new Promise(()=>{})};
   }
   return normal.fetcher(url,options);
  };
  // AbortSignal.timeout timers are unref'ed by Node: keep the test alive.
  const keepAlive=setTimeout(()=>{},200);
  try{
   await assert.rejects(wiki.load({api:'https://worker.example',fetcher,
    timeout:35}),/timeout|abort/i,stalled);
   assert.equal(visited.filter(url=>url.startsWith('./data/os/')).length,0,
    'A stalled D1 read must never unlock the public archive');
  }finally{clearTimeout(keepAlive)}
 }
});

test('optional RU translation bridge cannot stall an otherwise verified D1 Wiki',async()=>{
 const remote=catalog('online'),local=catalog('archive');
 remote.instances[0].blurb='English description from active D1';
 for(const stalled of ['fetch','json']){
  const normal=mockFetch(remote,local),visited=[];
  const fetcher=async(url,options)=>{
   visited.push(url);
   if(url.startsWith('./data/os/instances.json')){
    if(stalled==='fetch')return new Promise(()=>{});
    return {ok:true,json:()=>new Promise(()=>{})};
   }
   return normal.fetcher(url,options);
  };
  const keepAlive=setTimeout(()=>{},200);
  try{
   const result=await loader.load({api:'https://worker.example',
    fetcher,strict:true,timeout:35});
   assert.equal(result.source,'d1');
   assert.equal(result.data.items[1].name,'online');
   assert.equal(result.data.instances[0].blurb,remote.instances[0].blurb);
   assert.equal(result.data.instances[0].blurbRu,undefined,
    'An unavailable optional translation must not introduce older copy');
   assert.equal(visited.filter(url=>url.startsWith('./data/os/')).length,1);
  }finally{clearTimeout(keepAlive)}
 }
});

test('native body retry never pins a failed Wiki snapshot or mixes a successful older dataset',async()=>{
 for(const retainedSnapshot of ['snapshot-b','snapshot-a']){
  const runtime={location:{hostname:'bonaqu.github.io'},AbortSignal,AbortController,
   setTimeout,clearTimeout,console};
  Function('window',readFileSync(new URL('../pandora-studio-live-read.js',import.meta.url),'utf8'))(runtime);
  Function('window',source)(runtime);
  const rows=catalog('streamed current catalog'),reads=new Map();
  const transport=async url=>{
   const key=new URL(url).pathname.split('/').pop().replace('.json','');
   reads.set(key,(reads.get(key)||0)+1);
   const first=key==='meta'&&reads.get(key)===1;
   const snapshot=key==='meta'?(first?'snapshot-a':'snapshot-b'):retainedSnapshot;
   const headers={'x-ps-catalog':'d1','x-ps-catalog-snapshot':snapshot};
   if(first)return new Response(new ReadableStream({start(controller){
    controller.error(new TypeError('Connection dropped after headers'));
   }}),{status:200,headers});
   return new Response(JSON.stringify(rows[key]),{status:200,headers});
  };
  const pending=runtime.PandoraWikiCatalog.load({api:'https://worker.example',strict:true,
   fetcher:(url,options,config)=>runtime.PandoraStudioLiveRead.get(url,options,
    {...config,fetcher:transport,pause:async()=>{}})
  });
  if(retainedSnapshot==='snapshot-b'){
   const result=await pending;
   assert.equal(result.source,'d1');
   assert.equal(result.snapshot,'snapshot-b',
    'Failed snapshot-a body must not enter the accepted snapshot Set');
   assert.equal(result.data.items[1].name,'streamed current catalog');
   assert.equal(reads.get('meta'),2);
   assert.ok([...reads].every(([key,count])=>key==='meta'||count===1),
    'Healthy sibling datasets must not be downloaded again');
  }else{
   await assert.rejects(pending,/версия опубликованного каталога изменилась/,
    'A retried snapshot-b body cannot mix with accepted snapshot-a data');
   assert.equal(reads.get('meta'),2);
  }
 }
});
