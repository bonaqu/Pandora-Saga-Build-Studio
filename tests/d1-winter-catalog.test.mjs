import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {BASE,TARGET,BEFORE,AFTER,approvedSource,digest,transition,verifyPublic,publicRead,
 WINTER_1144,ZONE_DROPS_1145,approvedBaseline,publishReviewedSnowflakes}
 from '../scripts/publish-winter-catalog-once.mjs';
import {createCatalogD1Fixture} from './helpers/catalog-d1-fixture.mjs';

const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const importer=globalThis.PandoraCatalogImport;
const legacy=JSON.parse(read('data/localization/legacy-approved.v1.json'));
const schema=read('worker/migrations/0002_catalog.sql');
const script=fileURLToPath(new URL('scripts/publish-winter-catalog-once.mjs',root));
const source=Object.fromEntries(importer.files.map(k=>[k,JSON.parse(read('data/os/'+k+'.json'))]));

test('snowflake publication starts at the completed zone release and rejects the retired command',()=>{
 assert.equal(importer.files.length,17);
 assert.equal(importer.datasets.length,19);
 assert.ok(Object.isFrozen(WINTER_1144)&&Object.isFrozen(ZONE_DROPS_1145));
 assert.equal(WINTER_1144.BASE,'ps-b5dd95b0eeb04b6b94eb4fa80b173519');
 assert.equal(WINTER_1144.BEFORE,'83d24d33927c62ca8307e5501a3689ec940fa1d14b58f3a069ac68c5ab5f46dd');
 assert.equal(ZONE_DROPS_1145.BASE,WINTER_1144.TARGET);
 assert.equal(ZONE_DROPS_1145.BEFORE,WINTER_1144.AFTER);
 assert.equal(ZONE_DROPS_1145.BASE,'ps-27d5f07f4637b644d72ac8c1e27c5390');
 assert.equal(ZONE_DROPS_1145.BEFORE,'b00456a6a86cdecaa03e02f43b628c3cee67bc11f993a63eb10d5b51cbe221f7');
 assert.equal(BASE,ZONE_DROPS_1145.TARGET);
 assert.equal(BEFORE,ZONE_DROPS_1145.AFTER);
 assert.equal(TARGET,'ps-052f9055a3580c8cfd983e040dd4bd8b');
 assert.equal(BASE,'ps-a96bce33b319bd96217b84d9766f1a9f');
 assert.notEqual(BASE,TARGET);
 assert.equal(digest({b:[1,2],a:{z:0,x:null}}),digest({a:{x:null,z:0},b:[1,2]}));
 assert.notEqual(digest([0,null]),digest([null,0]));
 // Fail in the PR before the live job sees a late, unreviewed archive edit.
 // Future catalog releases can retire this job without retargeting its pins.
 if(existsSync(new URL('.github/workflows/publish-winter-catalog-once.yml',root)))
  assert.equal(digest(source),AFTER,'Review the final source before enabling this one-shot publication');
 if(digest(source)===AFTER){
  const approved=approvedSource();
  assert.equal(verifyPublic({snapshot:TARGET,catalog:approved},TARGET),TARGET);
  assert.throws(()=>verifyPublic({snapshot:BASE,catalog:approved}),/Unreviewed/);
  approved.items['1'].PEN=null;
  assert.throws(()=>verifyPublic({snapshot:TARGET,catalog:approved}),/Unreviewed/);
 }else assert.throws(approvedSource,/Unreviewed source/);
 assert.throws(()=>verifyPublic({snapshot:'wrong',catalog:source}),/snapshot/);
 const flag='--publish-owner-authorized-snowflakes-1147';
 for(const args of [[],['--publish'],['--publish-owner-authorized-zone-drops-1145'],['--publish-owner-authorized-winter-20261226'],[flag],[flag,'--force']]){
  const result=spawnSync(process.execPath,[script,...args],{env:{},timeout:15000,encoding:'utf8'});
  assert.equal(result.status,1,result.stderr);
  assert.match(result.stderr,args.length===1&&args[0]===flag?
   /Wrong publication context|Unreviewed source/:/Exact publication flag/);
 }
});

test('snowflake approval rejects any drift or change of multiplicity before the first SQL statement',async()=>{
 if(digest(source)!==AFTER)return assert.throws(approvedSource,/Unreviewed source/);
 const before=approvedBaseline(source);
 assert.equal(verifyPublic({snapshot:BASE,catalog:before},BASE),BASE);
 assert.deepEqual(source.tables.zoneDrops.map((z,i)=>z.rows.length-before.tables.zoneDrops[i].rows.length),
  Array(12).fill(0));
 assert.equal(before.tables.zoneDrops[11].rows[0].base,10);
 assert.equal(source.tables.zoneDrops[11].rows[0].base,65);
 assert.equal(before.meta.counts.trades,271);
 assert.equal(source.meta.counts.trades,272);
 assert.deepEqual(source.trades.trades.at(-1),{id:347,i:298,gold:0,honor:0,
  mats:[{i:300006,n:25}],npc:[2,3,32,33,34,35,475,702,715,736,740,972]});
 assert.match(source.items[300006].desc,/25 снежинок/);
 assert.match(source['strings.en'].items[300006].d,/25 Snowflakes/);
 const noSQL=()=>assert.fail('Unapproved input reached SQL');
 const altered=zoneDrops=>({...source,tables:{...source.tables,zoneDrops}});
 for(const edit of [
  zones=>zones.reverse(),
  zones=>zones[0].rows[0].base++,
  zones=>zones[7].rows.at(-1).items[0].i++,
  zones=>zones[6].rows.at(-1).perMember++,
  zones=>zones[8].rows.push(zones[8].rows.at(-1)),
  zones=>zones[11].rows.splice(2,1),
  zones=>zones[11].rows[11].mob=43105,
  zones=>zones[11].rows[0].base=64
 ]){
  const zones=structuredClone(source.tables.zoneDrops);
  edit(zones);
  await assert.rejects(publishReviewedSnowflakes(noSQL,before,altered(zones)),
   /Unapproved/);
 }
 await assert.rejects(publishReviewedSnowflakes(noSQL,source,source),/Live baseline/);
 await assert.rejects(publishReviewedSnowflakes(noSQL,before,{...source,skills:{}}),/Unapproved/);
});

test('reviewed update stages only the snow rule, trade, counts and RU/EN item copy and reads back the new snapshot through the Worker',async t=>{
 if(digest(source)!==AFTER)return assert.throws(approvedSource,/Unreviewed source/);
 const before=approvedBaseline(source);
 const fixture=createCatalogD1Fixture({catalog:before});
 t.after(fixture.close);
 fixture.sqlite.prepare('UPDATE catalog_entries SET snapshot=?').run(BASE);
 fixture.sqlite.prepare('UPDATE catalog_current SET snapshot=?').run(BASE);
 const changed=new Set();
 const query=async(sql,params=[])=>{
  if(sql.includes('ON CONFLICT'))
   for(const row of JSON.parse(params[1]))changed.add(row.dataset);
  const statement=fixture.DB.prepare(sql).bind(...params.map(String));
  return sql.startsWith('SELECT')?statement.all():statement.run();
 };
 await publishReviewedSnowflakes(query,before,source);
 assert.deepEqual([...changed].sort(),['items','meta','stringsEn','tables','trades']);
 assert.equal(fixture.active(),TARGET);
 const checked=await publicRead(url=>fixture.request(new URL(url).pathname));
 assert.equal(verifyPublic(checked,TARGET),TARGET);
 await assert.rejects(publishReviewedSnowflakes(query,before,source),/Unexpected authenticated snapshot/);
});

// Small synthetic records exercise the production SQL independently of Git
// history, branch depth, accounts, service bindings or future catalog edits.
function scenario(t){
 const counts=Object.fromEntries(importer.base.slice(1).map(name=>[name,1]));
 const before={meta:{counts},classes:{A:{name:'А'}},skills:{'7':{id:7}},souls:{'4':{id:4}},
  items:{'1':{id:1,name:'Спата',kind:'1H_SWORD',slot:'weapon',PEN:65}},
  monsters:{'2':{id:2}},drops:{'2':{d:[]}},maps:{'3':{mobs:[2]}},
  instances:[{id:8}],racialPassives:{HUMAN:{name:'Человек'}},
  itemForth:{'1':{7:[]}},unison:{'1':{members:[1]}},
  trades:{trades:[{id:12,i:1}],npcs:{},mapNames:{},limitMeta:{}},
  tables:{k:1},expertise:{limit:1},chests:{boxes:[]},
  'strings.en':{locale:'en',items:{'1':{n:'Gladius'}}}};
 const after=structuredClone(before);
 after.items['1'].desc='Оружие';
 after.items['251']={id:251,name:'Клинок-сосулька',kind:'1H_SWORD',slot:'weapon',PEN:null};
 after.items['15911218']={id:15911218,name:'Капюшон',kind:'DECO_HELMET',slot:'head'};
 after.meta.counts.items=3;
 after.trades.trades.push({id:40,i:251});after.meta.counts.trades++;
 after.trades.npcs['3']={name:'Мастер'};after.chests.boxes.push({i:251});
 after['strings.en'].items['251']={n:'Ice',d:'snow'.repeat(6500)};
 const normalized=importer.normalize(before,legacy),db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 db.exec(schema);
 // Use D1-only metadata and a locale count different from the archive.
 const locale=normalized.entries.legacyLocale;
 locale.length=1087;normalized.counts.legacyLocale=locale.length;
 locale[22].value.text='Only on D1';locale[22].value.source='Owner';
 const insert=db.prepare('INSERT INTO catalog_entries VALUES(?,?,?,?,?,?,?,?)');
 for(const k of normalized.datasets)for(const e of normalized.entries[k])
  insert.run(BASE,k,e.key,'Original',null,'',0,JSON.stringify(e.value));
 db.prepare('INSERT INTO catalog_current VALUES(1,?,?,?)').run(BASE,71,JSON.stringify(normalized.counts));
 const current=()=>db.prepare('SELECT * FROM catalog_current').get();
 const physical=snapshot=>db.prepare('SELECT dataset,record_key,name,kind,slot,is_costume_overlay,payload '+
  'FROM catalog_entries WHERE snapshot=? ORDER BY dataset,record_key').all(snapshot);
 const run=(hook,afterWrite)=>transition(async(sql,params=[])=>{
  const statement=db.prepare(sql),args=params.map(String);
  assert.ok(args.length<=20);
  assert.ok(Buffer.byteLength(JSON.stringify({sql,params:args}))<800*1024);
  if(sql.startsWith('SELECT')){
   const results=statement.all(...args).reverse();
   assert.ok(results.length<=250);return {results};
  }
  hook?.(sql,args);
  const result=statement.run(...args);afterWrite?.(sql);return {meta:{changes:result.changes}};
 },before,after);
 return {db,before,after,run,current,physical};
}

test('winter CAS preserves every unapproved byte, reconciles chunks and prohibits replay',async t=>{
 const {db,run,current,physical,after}=scenario(t);
 const original=physical(BASE);
 await run();
 assert.equal(current().snapshot,TARGET);
 const counts=JSON.parse(current().expected_counts);
 const next=importer.normalize(after,legacy);
 assert.deepEqual(counts,{...next.counts,legacyLocale:1087});
 assert.equal(counts.stringsEn,5);
 assert.deepEqual(physical(BASE),original);
 const stage=physical(TARGET);
 const stable=rows=>rows.filter(r=>['legacyLocale','classes','souls','skills','maps','expertise'].includes(r.dataset));
 assert.deepEqual(stable(stage),stable(original));
 const item=id=>stage.find(row=>row.dataset==='items'&&row.record_key===id);
 assert.equal(item('15911218').is_costume_overlay,1);
 assert.equal(item('251').is_costume_overlay,0);
 assert.equal(item('251').name,'Клинок-сосулька');
 assert.equal(JSON.parse(item('251').payload).PEN,null);
 assert.equal(JSON.parse(item('1').payload).PEN,65);
 await assert.rejects(run(),/Unexpected authenticated snapshot/);
 db.prepare('UPDATE catalog_current SET snapshot=?,published_at=71,expected_counts=?')
  .run(BASE,JSON.stringify({...counts,items:1,trades:1,stringsEn:1}));
 await assert.rejects(run(),/already exists/);
 assert.deepEqual(physical(TARGET),stage);
});

test('winter preflight rejects drift and missing records before staging',async t=>{
 const {db,run,physical,after}=scenario(t);
 db.exec("UPDATE catalog_entries SET payload='{}' WHERE dataset='skills'");
 await assert.rejects(run(),/Authenticated D1 mismatch/);
 assert.equal(physical(TARGET).length,0);
 db.exec("DELETE FROM catalog_entries WHERE dataset='skills'");
 await assert.rejects(run(),/row counts/);
 assert.equal(physical(TARGET).length,0);
 assert.equal(after.items['1'].PEN,65);
});

test('aborted batch cleans up only its own inactive stage',async t=>{
 const {run,current,physical}=scenario(t);
 const original=physical(BASE);
 await assert.rejects(run(sql=>{if(sql.includes('ON CONFLICT'))throw Error('offline')}),/offline/);
 assert.equal(current().snapshot,BASE);
 assert.deepEqual(physical(BASE),original);
 assert.equal(physical(TARGET).length,0);
});

for(const mode of ['competing publisher','legacy row','reviewed row']){
 test('atomic winter CAS rejects a last-moment change to '+mode,async t=>{
  const {db,run,current,physical}=scenario(t);
  const original=physical(BASE);
  await assert.rejects(run(sql=>{
   if(!sql.startsWith('UPDATE catalog_current'))return;
   if(mode==='competing publisher')db.exec("UPDATE catalog_current SET snapshot='another-owner'");
   else db.prepare('UPDATE catalog_entries SET name=? WHERE snapshot=? AND dataset=? AND record_key=?')
    .run('drift',TARGET,...(mode==='legacy row'?['legacyLocale','000001']:['items','251']));
  }),/D1 CAS lost/);
  assert.equal(current().snapshot,mode==='competing publisher'?'another-owner':BASE);
  assert.deepEqual(physical(BASE),original);
 });
}

test('public verification covers 17 files in one snapshot, including stringsEn',async()=>{
 const names=[];
 const respond=(url,id,where='d1')=>{
  const name=new URL(url).pathname.split('/').pop().split('.')[0];
  names.push(name);
  return new Response(JSON.stringify(source[name==='stringsEn'?'strings.en':name]),{headers:{
   'x-ps-catalog':where,'x-ps-catalog-snapshot':id}});
 };
 const live=await publicRead(url=>respond(url,TARGET));
 assert.equal(new Set(names).size,17);
 assert.equal(names.length,17);
 assert.ok(names.includes('stringsEn'));assert.deepEqual(live.catalog,source);
 await assert.rejects(publicRead(url=>respond(url,url.includes('stringsEn')?BASE:TARGET)),/mixed D1/);
 await assert.rejects(publicRead(url=>respond(url,BASE,'archive')),/provenance/);
});

test('lost CAS acknowledgement cannot erase a newly activated catalog',async t=>{
 const {run,current,physical}=scenario(t);
 const original=physical(BASE);
 await assert.rejects(run(null,sql=>{
  if(sql.startsWith('UPDATE catalog_current'))throw Error('transport failed');
 }),/CAS outcome unknown/);
 assert.equal(current().snapshot,TARGET);
 assert.ok(physical(TARGET).length>original.length);
 assert.deepEqual(physical(BASE),original);
 await assert.rejects(run(),/Unexpected authenticated snapshot/);
});
