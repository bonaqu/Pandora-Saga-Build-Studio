// The winter release has completed. Its pins are evidence, not a selectable
// mode. Only the four-map append and reviewed RU/EN copy from 1b8208b1cfd14a3e8d66b86c60b05e8ae5591854
// can use the production adapter in this revision.
// The archive supplies the approved delta. The active D1 snapshot supplies
// every untouched physical record, including legacyLocale and its metadata.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import '../pandora-os-catalog-import.js';

const {files,datasets,normalize}=globalThis.PandoraCatalogImport;
const ACCOUNT='57ac934cd0f0a7f5e8533177d612f893';
const DATABASE='0f8fbcd8-be06-414c-844b-a2091fdf6784';
const API='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/d1/database/'+DATABASE+'/query';
const PUBLIC='https://ps-build-studio-cloud.bonaqu.workers.dev/api/catalog/';
const FLAG='--publish-owner-authorized-zone-drops-1145';
const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?
 Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
const canonical=value=>JSON.stringify(canon(value));
export const digest=value=>createHash('sha256').update(canonical(value)).digest('hex');
const pins=(BASE,BEFORE,AFTER)=>Object.freeze({
 BASE,BEFORE,AFTER,TARGET:'ps-'+digest([BASE,BEFORE,AFTER]).slice(0,32)
});
export const WINTER_1144=pins('ps-b5dd95b0eeb04b6b94eb4fa80b173519',
 '83d24d33927c62ca8307e5501a3689ec940fa1d14b58f3a069ac68c5ab5f46dd',
 'b00456a6a86cdecaa03e02f43b628c3cee67bc11f993a63eb10d5b51cbe221f7');
export const ZONE_DROPS_1145=pins(WINTER_1144.TARGET,WINTER_1144.AFTER,
 'd710e3b9adcb4f1ce3067098100d24375b8637141f2d93f6ca430d0a03be873e');
export const {BASE,BEFORE,AFTER,TARGET}=ZONE_DROPS_1145;
const ensure=(ok,message)=>{if(!ok)throw Error(message)};
const parse=text=>{try{return JSON.parse(text)}catch{throw Error('Invalid catalog JSON')}};
const read=path=>parse(readFileSync(new URL('../data/'+path+'.json',import.meta.url),'utf8'));
const legacy=read('localization/legacy-approved.v1');
// Exact OS rows in source order. Krampus Grounds really contains ten
// repeated entries per monster. Do not combine them into a single chance.
function zoneTail(map){
 const drop=(mob,base,perMember,i)=>({mob,base,perMember,kind:'hook',items:[{i,lo:0,hi:0}]});
 if([2002002,2003002,2004002].includes(map))return [
  drop(43210,100,0,80591),drop(43207,100,0,80591),
  drop(43210,10,10,300006),drop(43207,10,10,300006)
 ];
 if(map===4002001)return [43104,43105].flatMap(mob=>
  Array.from({length:10},()=>drop(mob,10,12.857142857142858,300006)));
 return [];
}
// Reconstruct the frozen pre-release texts separately from the zone checks.
// This witness never supplies production writes. Both complete catalogs are
// pinned, and the reconstructed source must equal the actual live snapshot.
function priorTerminology(after){
 const en=structuredClone(after['strings.en']);
 const mixedSpi=new Set(['2653','2655','2855','2857','11073','11082','11214','15092']);
 const mixedSta=new Set(['2224','11214','12103','14094','15053']);
 for(const section of ['items','souls'])for(const [id,r] of Object.entries(en[section])){
  if(typeof r.d!=='string')continue;
  r.d=r.d.replace(/\bSPR\b(?=\s*[+-]\d)/g,mixedSpi.has(id)?'Spi':'SPI');
  if(mixedSta.has(id))r.d=r.d.replace(/\bSTA\b(?=\s*[+-]\d)/g,'Sta');
 }
 en.items[11212].d+='<br>INT +1 for every 4 levels of enhancement';
 en.skills[320012001].d=en.skills[320012001].d.replace('Intellect.','Intelligence.');
 delete en.maps[4001003];delete en.maps[4002001];delete en.items[51060];
 const meta=structuredClone(after.meta);
 meta.localeCounts.en.items=Object.keys(en.items).length;
 return {meta,'strings.en':en,maps:{...after.maps,4002001:{
   ...after.maps[4002001],name:'Krampus Grounds (preview)'}},
  skills:{...after.skills,320012001:{...after.skills[320012001],
   desc:'Увеличивает силу, проворство и интеллект цели.'}}};
}
export function approvedBaseline(after){
 const zones=after?.tables?.zoneDrops;
 ensure(Array.isArray(zones)&&zones.length===12&&new Set(zones.map(z=>z.map)).size===12,
  'Expected 12 distinct zones');
 const zoneDrops=zones.map(zone=>{
  const tail=zoneTail(zone.map);
  ensure(Array.isArray(zone.rows),'Missing zone rows');
  if(!tail.length)return zone;
  ensure(canonical(zone.rows.slice(-tail.length))===canonical(tail),
   'Unexpected appended rows for map '+zone.map);
  return {...zone,rows:zone.rows.slice(0,-tail.length)};
 });
 const total=groups=>groups.reduce((n,z)=>n+z.rows.length,0);
 ensure(total(zones)===337&&total(zoneDrops)===305,'Expected exactly 32 new zone rules');
 ensure(digest(after)===AFTER,'Unapproved target catalog');
 const before={...after,...priorTerminology(after),tables:{...after.tables,zoneDrops}};
 ensure(digest(before)===BEFORE,'Unapproved changes outside the reviewed map and terminology delta');
 return before;
}
export function approvedSource(){
 const source=Object.fromEntries(files.map(k=>[k,read('os/'+k)]));
 ensure(digest(source)===AFTER,'Unreviewed source catalog');
 approvedBaseline(source);
 normalize(source,legacy);
 return source;
}
export function verifyPublic({snapshot,catalog},required){
 const expected=snapshot===BASE?BEFORE:snapshot===TARGET?AFTER:null;
 ensure(expected&&(!required||required===snapshot),'Unexpected public D1 snapshot');
 ensure(digest(catalog)===expected,'Unreviewed public catalog data');
 return snapshot;
}
export async function publicRead(fetchSource=fetch){
 const catalog={};let snapshot;
 for(const key of files){
  const name=key==='strings.en'?'stringsEn':key;
  const response=await fetchSource(PUBLIC+name+'.json?zoneDrops1145='+Date.now(),{
   redirect:'error',cache:'no-store',signal:AbortSignal.timeout(25000)});
  const id=response.headers.get('x-ps-catalog-snapshot');
  ensure(response.ok&&response.headers.get('x-ps-catalog')==='d1'&&id&&
   (!snapshot||snapshot===id),'Missing or mixed D1 provenance for '+name);
  snapshot=id;catalog[key]=parse(await response.text());
 }
 return {snapshot,catalog};
}
async function confirmPublic(){
 for(let n=0;n<5;n++){
  try{return verifyPublic(await publicRead(),TARGET)}
  catch(e){if(n===4)throw e;await new Promise(r=>setTimeout(r,3000))}
 }
}
// This is the only production binding. SQL execution in tests requires
// an explicitly supplied local adapter and never consults this binding.
function authorizedQuery(){
 const env=process.env;
 ensure(env.GITHUB_ACTIONS==='true'&&env.GITHUB_EVENT_NAME==='push'&&
  env.GITHUB_REPOSITORY==='bonaqu/Pandora-Saga-Build-Studio'&&
  env.GITHUB_WORKFLOW_REF===env.GITHUB_REPOSITORY+'/.github/workflows/publish-winter-catalog-once.yml@refs/heads/bonaqu_projects'&&
  env.PS_PREVIOUS_COMMIT==='1b8208b1cfd14a3e8d66b86c60b05e8ae5591854'&&
  env.GITHUB_REF==='refs/heads/bonaqu_projects'&&env.CLOUDFLARE_ACCOUNT_ID===ACCOUNT&&
  env.PS_D1_DATABASE_ID===DATABASE&&env.CLOUDFLARE_API_TOKEN?.length>=16,
  'Wrong publication context, target or unavailable authorization');
 return async(sql,params=[])=>{
  const response=await fetch(API,{method:'POST',redirect:'error',
   headers:{Authorization:'Bearer '+env.CLOUDFLARE_API_TOKEN,'Content-Type':'application/json'},
   body:JSON.stringify({sql,params:params.map(String)}),signal:AbortSignal.timeout(45000)});
  const body=await response.json().catch(()=>null);
  ensure(response.ok&&body?.success===true&&body.result?.length===1&&body.result[0]?.success===true,
   'D1 request unsuccessful (HTTP '+response.status+')');
  return body.result[0];
 };
}
const columns='dataset,record_key,name,kind,slot,is_costume_overlay,payload';
const id=row=>row.dataset+'/'+row.record_key;
const keyOrder=(a,b)=>a.record_key<b.record_key?-1:a.record_key>b.record_key?1:0;
const state=async query=>(await query(
 'SELECT snapshot,published_at,expected_counts FROM catalog_current WHERE id=1')).results[0];
async function readRows(query,snapshot,counts){
 ensure(Object.keys(counts).length===datasets.length&&datasets.every(k=>
  Number.isSafeInteger(counts[k])&&counts[k]>0&&counts[k]<=10000),'Invalid expected_counts');
 const expected=Object.values(counts).reduce((a,b)=>a+b,0);
 const rows=new Map(),observed=Object.fromEntries(datasets.map(k=>[k,0]));
 // Bounded pages keep D1 response sizes small. Neither comparisons nor
 // updates depend on the order in which a dataset was originally inserted.
 for(let offset=0;offset<=expected;offset+=250){
  const page=(await query('SELECT '+columns+' FROM catalog_entries WHERE snapshot=? '+
   'ORDER BY dataset,record_key LIMIT 250 OFFSET ?',[snapshot,offset])).results;
  for(const row of page){
   ensure(Object.hasOwn(observed,row.dataset)&&!rows.has(id(row))&&
    typeof row.record_key==='string'&&typeof row.payload==='string','Invalid D1 row or duplicate');
   observed[row.dataset]++;rows.set(id(row),row);
  }
  if(page.length<250)break;
 }
 ensure(canonical(observed)===canonical(counts),'D1 row counts do not match expected_counts');
 return rows;
}
function assertContent(rows,catalog){
 const by=Object.fromEntries(datasets.map(k=>[k,[]]));
 for(const row of rows.values())by[row.dataset].push(row);
 for(const group of Object.values(by))group.sort(keyOrder);
 const payload=row=>parse(row.payload);
 const only=group=>{
  ensure(group.length===1&&group[0].record_key==='all','Invalid singleton record');
  return payload(group[0]);
 };
 for(const key of files){
  const k=key==='strings.en'?'stringsEn':key,group=by[k];
  let value;
  if(k==='meta')value=only(group);
  else if(k==='trades')value={trades:group.map(payload),...only(by.tradeMeta)};
  else if(k==='instances')value=group.map(payload);
  else if(['tables','expertise','chests','stringsEn'].includes(k))
   value=parse(group.map(payload).map((part,i)=>{
    ensure(part.chunk===i&&typeof part.data==='string','Malformed D1 chunk '+k);
    return part.data;
   }).join(''));
  else value=Object.fromEntries(group.map(row=>[row.record_key,payload(row)]));
  ensure(digest(value)===digest(catalog[key]),'Authenticated D1 mismatch for '+k);
 }
 ensure(by.legacyLocale.length>=1000,'Legacy localization missing');
 for(const row of by.legacyLocale)payload(row);
}
function rowFor(dataset,{key,value}){
 const kind=dataset==='items'?String(value.kind||''):'';
 return {dataset,record_key:key,name:String(value.name||'').slice(0,240),
  kind:kind.slice(0,60),slot:String(value.slot||'').slice(0,40),
  is_costume_overlay:Number(kind.startsWith('DECO_')),payload:JSON.stringify(value)};
}
function prepare(original,before,after,oldCounts){
 const prior=normalize(before,legacy),next=normalize(after,legacy);
 const planned=new Map(original),changes=[],counts={...oldCounts};
 for(const k of datasets){
  if(k==='legacyLocale')continue;
  const sourceKey=k==='tradeMeta'?'trades':k==='stringsEn'?'strings.en':k;
  if(digest(before[sourceKey])===digest(after[sourceKey]))continue;
  const oldKeys=new Set(prior.entries[k].map(entry=>entry.key));
  ensure(oldKeys.size===oldCounts[k]&&[...oldKeys].every(key=>original.has(k+'/'+key)),
   'Unexpected physical keys in '+k);
  for(const entry of next.entries[k]){
   const row=rowFor(k,entry),prev=original.get(id(row));
   oldKeys.delete(entry.key);
   if(prev&&canonical(parse(prev.payload))===canonical(entry.value))continue;
   planned.set(id(row),row);changes.push(row);
  }
  ensure(!oldKeys.size,'Deleting existing records is forbidden in '+k);
  counts[k]=next.counts[k];
 }
 assertContent(planned,after);
 return {planned,changes,counts};
}
function assertExact(rows,planned){
 ensure(rows.size===planned.size,'Wrong physical row count');
 for(const [key,row] of planned)
  ensure(canonical(rows.get(key))===canonical(row),'Unapproved physical change in '+key);
}
function batches(changes){
 const list=[];let batch=[];
 for(const row of changes){
  ensure(Buffer.byteLength(JSON.stringify(row))<24000,'Oversized catalog record');
  if(batch.length>=25||Buffer.byteLength(JSON.stringify([...batch,row]))>42000){
   list.push(batch);batch=[];
  }
  batch.push(row);
 }
 if(batch.length)list.push(batch);
 return list;
}
const currentGuard='EXISTS(SELECT 1 FROM catalog_current WHERE id=1 AND snapshot=? AND published_at=? AND expected_counts=?)';
const copySQL='INSERT INTO catalog_entries(snapshot,'+columns+') SELECT ?,'+columns+
 ' FROM catalog_entries WHERE snapshot=? AND '+currentGuard+
 ' AND NOT EXISTS(SELECT 1 FROM catalog_entries WHERE snapshot=?)';
const fields=columns.split(',').map(col=>"json_extract(value,'$."+col+"')").join(',');
const changeSQL='INSERT INTO catalog_entries(snapshot,'+columns+') SELECT ?,'+fields+
 ' FROM json_each(?) WHERE '+currentGuard+
 ' ON CONFLICT(snapshot,dataset,record_key) DO UPDATE SET name=excluded.name,kind=excluded.kind,'+
 'slot=excluded.slot,is_costume_overlay=excluded.is_costume_overlay,payload=excluded.payload';
const casSQL='UPDATE catalog_current SET snapshot=?,published_at=?,expected_counts=? '+
 'WHERE id=1 AND snapshot=? AND published_at=? AND expected_counts=? '+
 'AND (SELECT COUNT(*) FROM catalog_entries WHERE snapshot=?)=?+0 '+
 // Close the verification-to-switch race in SQLite itself. Every reviewed
 // replacement must be present. All other staged rows must match the source
 // byte-for-byte, including nullable columns and D1-only legacy strings.
 'AND (WITH reviewed AS (SELECT '+fields+' FROM json_each(?)) SELECT '+
 'NOT EXISTS(SELECT * FROM reviewed EXCEPT SELECT '+columns+' FROM catalog_entries WHERE snapshot=?) '+
 'AND NOT EXISTS(SELECT '+columns+' FROM catalog_entries WHERE snapshot=? '+
 'EXCEPT SELECT '+columns+' FROM catalog_entries WHERE snapshot=? EXCEPT SELECT * FROM reviewed))';
function checkChanges(result,count){
 ensure(Number(result?.meta?.changes)===count,'Unexpected D1 change count');
}
// An injected SQL adapter makes the real staging, verification and CAS path
// testable in SQLite. No credential, HTTP call or active-target override here.
export async function transition(query,before,after,report=()=>{}){
 const active=await state(query);
 ensure(active?.snapshot===BASE,'Unexpected authenticated snapshot');
 const lease=[BASE,active.published_at,active.expected_counts];
 const original=await readRows(query,BASE,parse(active.expected_counts));
 assertContent(original,before);
 const {planned,changes,counts}=prepare(original,before,after,parse(active.expected_counts));
 ensure(changes.length>0,'Missing publication delta');
 const previous=(await query('SELECT COUNT(*) AS n FROM catalog_entries WHERE snapshot=?',[TARGET])).results[0];
 ensure(Number(previous.n)===0,'Target already exists, refusing to overwrite or replay');
 // A single atomic copy also claims the stage. A competing run which loses
 // this race must neither update nor clean up somebody else's staged rows.
 checkChanges(await query(copySQL,[TARGET,BASE,...lease,TARGET]),original.size);
 let attempted=false;
 try{
  for(const batch of batches(changes))
   checkChanges(await query(changeSQL,[TARGET,JSON.stringify(batch),...lease]),batch.length);
  const staged=await readRows(query,TARGET,counts);
  assertExact(staged,planned);assertContent(staged,after);
  const published=Date.now(),serialized=JSON.stringify(counts);
  const params=[TARGET,published,serialized,...lease,TARGET,planned.size,JSON.stringify(changes),TARGET,TARGET,BASE];
  // The SQL is constant size. Only this atomic predicate binds the whole
  // delta. Even the JSON-escaped request must remain under 800 KiB.
  ensure(Buffer.byteLength(JSON.stringify({sql:casSQL,params}))<800*1024,'CAS request too large');
  attempted=true;
  const switched=await query(casSQL,params).catch(()=>{
   throw Error('CAS outcome unknown. Check the active snapshot before retrying');
  });
  ensure(Number(switched?.meta?.changes)===1,'D1 CAS lost or staging incomplete, inspect target');
  report('D1 CAS confirmed for '+TARGET+'. Checking authenticated data.');
  const latest=await state(query);
  ensure(latest?.snapshot===TARGET&&String(latest.published_at)===String(published)&&
   latest.expected_counts===serialized,'D1 pointer changed after CAS');
  const readback=await readRows(query,TARGET,counts);
  assertExact(readback,planned);assertContent(readback,after);
  ensure((await state(query))?.snapshot===TARGET,'D1 changed during authenticated readback');
  report('Verified all 19 D1 datasets. Changed physical rows: '+changes.length);
 }catch(error){
  if(!attempted)await query('DELETE FROM catalog_entries WHERE snapshot=? AND '+currentGuard,[TARGET,...lease]);
  // Once CAS was sent a timeout cannot tell us whether the pointer moved.
  // Never delete a possibly activated or previously activated snapshot.
  throw error;
 }
}
// The production path is narrower than the SQL core used in isolated tests.
export async function publishReviewedZoneDrops(query,before,after,report){
 const expected=approvedBaseline(after);
 ensure(canonical(before)===canonical(expected),'Live baseline differs from the approved zone rules');
 await transition(query,before,after,report);
}
async function main(flag){
 ensure(['--preflight',FLAG,'--verify-published'].includes(flag),'Exact publication flag required');
 const after=approvedSource();
 if(flag==='--verify-published'){await confirmPublic();console.log('Public D1 verified 17/17');return}
 const query=flag===FLAG?authorizedQuery():null;
 const live=await publicRead();
 const snapshot=verifyPublic(live);
 if(flag==='--preflight'){console.log('Public D1 verified 17/17 at '+snapshot);return}
 if(snapshot===TARGET){
  const active=await state(query);
  ensure(active?.snapshot===TARGET,'Inconsistent active pointer');
  const rows=await readRows(query,TARGET,parse(active.expected_counts));
  assertContent(rows,after);
  ensure((await state(query))?.snapshot===TARGET,'D1 changed during repeated verification');
  console.log('Already published and verified. No writes.');return;
 }
 await publishReviewedZoneDrops(query,live.catalog,after,console.log);
 try{await confirmPublic()}
 catch(e){throw Error('D1 activated. Public verification still incomplete: '+e.message)}
 console.log('Public D1 verified 17/17 at '+TARGET);
}
if(process.argv[1]===fileURLToPath(import.meta.url))
 main(process.argv.length===3?process.argv[2]:'').catch(error=>{
  console.error(error.message);process.exitCode=1;
 });
