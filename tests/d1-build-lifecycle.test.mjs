import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker/index.js';

const key='a'.repeat(43),other='b'.repeat(43),guestKey='f'.repeat(64);
const ORIGIN='https://bonaqu.github.io';
function database(){
 const rows=new Map();
 return {seed(owner,id,payload,deleted_at=null){
  rows.set(owner+':'+id,{build_id:id,payload,deleted_at});
 },prepare(sql){
  if(sql.startsWith('SELECT a.id,a.username,a.owner_hash FROM user_accounts'))return {bind(tokenHash){return {first:async()=>({owner_hash:tokenHash})}}};
  if(sql.includes('FROM sqlite_master'))return {all:async()=>({
   results:sql.includes("name='shared_build_sources'")?[]:[{name:'private_builds'}]
  })};
  if(sql.startsWith('SELECT build_id,payload,deleted_at FROM'))return{bind(owner){
   return{all:async()=>({results:[...rows.entries()].filter(([k])=>k.startsWith(owner+':')).map(([,v])=>v)})};
  }};
  if(sql.startsWith('SELECT build_id,deleted_at FROM'))return{bind(owner,id){
   return{first:async()=>rows.get(owner+':'+id)||null};
  }};
  if(sql.startsWith('SELECT COUNT(*) AS total'))return{bind(owner){
   return{first:async()=>({total:[...rows.keys()].filter(k=>k.startsWith(owner+':')).length})};
  }};
  if(sql.startsWith('SELECT payload,deleted_at FROM private_builds'))return{bind(owner,id){
   return{first:async()=>{const row=rows.get(owner+':'+id);return row?{payload:row.payload,deleted_at:row.deleted_at}:null}};
  }};
  if(sql.startsWith('INSERT INTO private_builds')){
   const deleting=sql.includes("VALUES(?,?,'{}'");
   return{bind(...values){
    return{run:async()=>{
     if(deleting){
      const [owner,id,time,deletedAt]=values;
      rows.set(owner+':'+id,{build_id:id,payload:'{}',updated_at:time,deleted_at:deletedAt});
     }else{
      const [owner,id,payload,time]=values;
      const previous=rows.get(owner+':'+id);
      let stored=null;
      try{stored=previous?JSON.parse(previous.payload):null}catch{}
      const valid=stored&&stored.id===id&&typeof stored.name==='string'&&
       stored.name.trim()&&stored.name.length<=70&&
       Number.isSafeInteger(stored.at)&&stored.at>=0&&
       stored.data&&typeof stored.data==='object'&&!Array.isArray(stored.data)&&
       Number.isInteger(stored.data.race)&&stored.data.race>=0&&stored.data.race<=5&&
       Number.isInteger(stored.data.job)&&stored.data.job>=0&&stored.data.job<28&&
       Number.isInteger(stored.data.level)&&stored.data.level>=1&&stored.data.level<=55;
      if(previous&&(previous.deleted_at!==null||!valid||
        stored.at>time||(stored.at===time&&previous.payload!==payload)))
        return{meta:{changes:0}};
      rows.set(owner+':'+id,{build_id:id,payload,updated_at:time,deleted_at:null});
     }
     return{meta:{changes:1}};
    }};
   }};
  }
  throw Error('Unexpected SQL '+sql);
 }};
}
function request(method,body,token=key){
 return new Request('https://ps-build-studio-cloud.bonaqu.workers.dev/api/library',{
  method,headers:{Origin:ORIGIN,Authorization:'Bearer '+token,'Content-Type':'application/json'},
  ...(body?{body:JSON.stringify(body)}:{})
 });
}

// Run the actual Worker UPSERT as SQL as well as through the older Map fixture.
// Only account authentication is stubbed; every library query uses SQLite.
function sqliteDatabase(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('../worker/migrations/0004_private_builds.sql',import.meta.url),'utf8'));
 let beforePut=null,afterLookup=null;
 return {
  close:()=>sql.close(),
  beforePut:callback=>{beforePut=callback},
  afterLookup:callback=>{afterLookup=callback},
  seed(owner,id,payload,deletedAt=null){
   let at=0;try{at=JSON.parse(payload)?.at||0}catch{}
   sql.prepare('INSERT OR REPLACE INTO private_builds(owner_hash,build_id,payload,updated_at,deleted_at) VALUES(?,?,?,?,?)')
    .run(owner,id,payload,at,deletedAt);
  },
  prepare(query){
   if(query.startsWith('SELECT a.id,a.username,a.owner_hash FROM user_accounts'))
    return {bind(tokenHash){return {first:async()=>({owner_hash:tokenHash})}}};
   const statement=sql.prepare(query);
   const bind=(...args)=>({
    first:async()=>{
     const row=statement.get(...args)||null;
     if(afterLookup&&query.startsWith('SELECT build_id,deleted_at FROM')){
      const callback=afterLookup;afterLookup=null;callback();
     }
     return row;
    },
    all:async()=>({results:statement.all(...args)}),
    run:async()=>{
     if(beforePut&&query.startsWith('INSERT INTO private_builds')&&
       !query.includes("VALUES(?,?,'{}'")){
      const callback=beforePut;beforePut=null;callback();
     }
     return {meta:{changes:Number(statement.run(...args).changes)}};
    }
   });
   return {...bind(),bind};
  }
 };
}
const mergeHost={};
Function('window',readFileSync(new URL('../pandora-studio-build-library-merge.js',import.meta.url),'utf8'))(mergeHost);
const accountHash=async(token=key)=>Buffer.from(await crypto.subtle.digest(
 'SHA-256',new TextEncoder().encode(token))).toString('base64url');

for(const [kind,createDB] of [['Map DB',database],['SQLite',sqliteDatabase]]){
 test(kind+': Worker roundtrip retains creation order after overwriting the first build',async()=>{
  const DB=createDB();
  try{
   const first={id:'a'.repeat(32),name:'First',at:100,createdAt:100,
    data:{race:4,job:0,level:45,points:{slash:' +040.0 '}}};
   const second={id:'b'.repeat(32),name:'Second',at:200,createdAt:200,
    data:{race:5,job:16,level:50}};
   const overwritten={...first,at:300};
   for(const entry of [first,second,overwritten]){
    const saved=await worker.fetch(request('POST',{action:'put',entry}),{DB});
    assert.equal(saved.status,200,await saved.text());
   }
   const {records}=await(await worker.fetch(request('GET'),{DB})).json();
   assert.deepEqual(records.find(row=>row.id===first.id)?.entry,overwritten);
   assert.deepEqual(records.find(row=>row.id===second.id)?.entry,second);
   const merged=mergeHost.PandoraBuildLibraryMerge.reconcile({
    local:[overwritten,second],remote:records,activeId:first.id,newId:()=> 'c'.repeat(32)});
   assert.deepEqual(merged.merged.map(row=>[row.id,row.createdAt]),[
    [first.id,100],[second.id,200]]);
   assert.equal(merged.activeId,first.id);assert.equal(merged.copies,0);
   assert.deepEqual(merged.outgoing,[]);
   assert.deepEqual((await(await worker.fetch(request('GET',null,other),{DB})).json()).records,[]);
  }finally{DB.close?.()}
 });

 test(kind+': invalid optional creation dates are omitted without rejecting a valid hero',async()=>{
  const DB=createDB(),id='1'.repeat(32),entry={id,name:'Bounds',at:10,
   data:{race:0,job:0,level:45}};
  try{
   for(const invalid of [-1,0.5,'100',null,false,[],{},Number.MAX_SAFE_INTEGER+1]){
    const result=await worker.fetch(request('POST',{
     action:'put',entry:{...entry,createdAt:invalid}}),{DB});
    assert.equal(result.status,200,JSON.stringify(invalid));
    const listed=(await(await worker.fetch(request('GET'),{DB})).json()).records;
    assert.deepEqual(listed.find(x=>x.id===id).entry,entry);
   }
   for(const [index,createdAt] of [undefined,0,500,Number.MAX_SAFE_INTEGER].entries()){
    const row={...entry,id:String(index+2).repeat(32),
     ...(createdAt===undefined?{}:{createdAt})};
    const result=await worker.fetch(request('POST',{action:'put',entry:row}),{DB});
    assert.equal(result.status,200,await result.text());
    const listed=(await(await worker.fetch(request('GET'),{DB})).json()).records;
    assert.deepEqual(listed.find(x=>x.id===row.id).entry,row,
     'An absent creation date stays absent; createdAt may legitimately exceed at');
   }
  }finally{DB.close?.()}
 });
}

test('SQLite: legacy PUTs retain known creation dates without relaxing revision conflicts',async()=>{
 const DB=sqliteDatabase(),id='c'.repeat(32),base={id,name:'Original',at:100,
  data:{race:1,job:0,level:45}};
 const send=entry=>worker.fetch(request('POST',{action:'put',entry}),{DB});
 const current=async()=>((await(await worker.fetch(request('GET'),{DB})).json())
  .records.find(x=>x.id===id));
 try{
  assert.equal((await send(base)).status,200);
  assert.equal(Object.hasOwn((await current()).entry,'createdAt'),false);
  assert.equal((await send({...base,createdAt:50})).status,200,
   'An exact retry after an old Worker may add the caller\'s known creation date');
  assert.equal((await current()).entry.createdAt,50);
  assert.equal((await send(base)).status,200,
   'An old client retry omitting the optional date is still idempotent');
  assert.equal((await send({...base,at:200})).status,200);
  assert.equal((await current()).entry.createdAt,50);
  assert.equal((await send({...base,at:200,createdAt:999})).status,200);
  assert.equal((await current()).entry.createdAt,50,'The original known date stays authoritative');
  for(const createdAt of [null,'1',false,-1,0.5,{},[],Number.MAX_SAFE_INTEGER+1]){
   assert.equal((await send({...base,at:200,createdAt})).status,200);
   assert.equal((await current()).entry.createdAt,50,'Invalid optional input cannot erase a known date');
  }
  for(const entry of [{...base,at:200,name:'Other'},
    {...base,at:200,data:{...base.data,level:54}},
    {...base,at:200,createdAt:50,data:{...base.data,stats:{str:9}}},
    {...base,at:200,data:{...base.data,createdAt:50}}]){
   const result=await send(entry);
   assert.equal(result.status,409);assert.equal((await result.json()).reason,'conflict');
  }
  const stale=await send({...base,at:150,createdAt:1});
  assert.equal(stale.status,409);assert.equal((await stale.json()).reason,'stale');
  assert.deepEqual((await current()).entry,{...base,at:200,createdAt:50});
  assert.equal((await worker.fetch(request('POST',{action:'delete',id}),{DB})).status,200);
  const deleted=await send({...base,at:300,createdAt:50});
  assert.equal(deleted.status,409);assert.equal((await deleted.json()).reason,'deleted');
  assert.deepEqual(await current(),{id,deleted:true,entry:null});
 }finally{DB.close()}
});

test('SQLite: a concurrent creation date or tombstone is respected inside the actual UPSERT',async()=>{
 const DB=sqliteDatabase(),owner=await accountHash(),id='d'.repeat(32);
 const first={id,name:'Before',at:100,data:{race:1,job:0,level:45}};
 const send=entry=>worker.fetch(request('POST',{action:'put',entry}),{DB});
 try{
  assert.equal((await send(first)).status,200);
  DB.beforePut(()=>DB.seed(owner,id,JSON.stringify({...first,at:150,createdAt:40})));
  assert.equal((await send({...first,name:'After',at:200})).status,200);
  let records=(await(await worker.fetch(request('GET'),{DB})).json()).records;
  assert.deepEqual(records[0].entry,{...first,name:'After',at:200,createdAt:40});
  DB.beforePut(()=>DB.seed(owner,id,'{}',250));
  const deleted=await send({...first,at:300,createdAt:40});
  assert.equal(deleted.status,409);assert.equal((await deleted.json()).reason,'deleted');
  records=(await(await worker.fetch(request('GET'),{DB})).json()).records;
  assert.deepEqual(records,[{id,deleted:true,entry:null}]);
 }finally{DB.close()}
});

test('SQLite: creation metadata cannot bypass malformed-row quarantine',async()=>{
 const DB=sqliteDatabase(),owner=await accountHash();
 try{
  for(const [id,payload] of [['7'.repeat(32),'{broken JSON'],
   ['8'.repeat(32),JSON.stringify({id:'8'.repeat(32),name:'Invalid',at:1,
    createdAt:0,data:{race:1,job:99,level:45}})]]){
   DB.seed(owner,id,payload);
   const result=await worker.fetch(request('POST',{action:'put',entry:{id,
    name:'Replacement',at:300,createdAt:0,data:{race:1,job:0,level:45}}}),{DB});
   assert.equal(result.status,409);assert.equal((await result.json()).reason,'unavailable');
   const listed=(await(await worker.fetch(request('GET'),{DB})).json()).records;
   assert.deepEqual(listed.find(row=>row.id===id),{id,deleted:false,entry:null,unavailable:true});
  }
 }finally{DB.close()}
});

test('SQLite: preserving server creation metadata still enforces the final UTF-16 payload limit',async()=>{
 const DB=sqliteDatabase(),owner=await accountHash();
 try{
  for(const [index,unit] of ['x','😀'].entries()){
   const id=String(index+5).repeat(32),createdAt=Number.MAX_SAFE_INTEGER;
   const original={id,name:'Boundary',at:100,createdAt,data:{race:1,job:0,level:45}};
   DB.seed(owner,id,JSON.stringify(original));
   const candidate={id,name:'Boundary',at:200,data:{...original.data,padding:''}};
   const remaining=41971-JSON.stringify(candidate).length;
   candidate.data.padding=unit.repeat(Math.floor(remaining/unit.length))+
    'x'.repeat(remaining%unit.length);
   assert.equal(JSON.stringify(candidate).length,41971);
   const sent=await worker.fetch(request('POST',{action:'put',entry:candidate}),{DB});
   assert.equal(sent.status,200,await sent.text());
   const list=async()=>(await(await worker.fetch(request('GET'),{DB})).json())
    .records.find(row=>row.id===id).entry;
   const full=await list();
   assert.equal(full.createdAt,createdAt);
   assert.equal(JSON.stringify(full).length,42000);
   const rejected=await worker.fetch(request('POST',{action:'put',entry:{...candidate,at:201,
    data:{...candidate.data,padding:candidate.data.padding+'x'}}}),{DB});
   assert.equal(rejected.status,413,'The retained metadata must not push storage above 42000');
   assert.equal((await rejected.json()).reason,'build_too_large');
   assert.deepEqual(await list(),full,'A rejected oversized update leaves the full prior record intact');
  }
 }finally{DB.close()}
});

const capacityEntry=index=>({id:index.toString(16).padStart(32,'0'),name:'Saved '+index,
 at:1000+index,createdAt:index,data:{race:1,job:0,level:45}});
async function seedCapacity(DB,count,{owner,start=1}={}){
 owner??=await accountHash();
 const entries=Array.from({length:count},(_,index)=>capacityEntry(start+index));
 for(const entry of entries)DB.seed(owner,entry.id,JSON.stringify(entry));
 return entries;
}
const sqliteRecords=async DB=>(await(await worker.fetch(request('GET'),{DB})).json()).records;

test('SQLite: permanent library rejections distinguish character, capacity and payload boundaries',async()=>{
 const DB=sqliteDatabase(),base=capacityEntry(1);
 try{
  for(const data of [{race:null,job:null,level:1},{race:0,job:28,level:1},
   {race:0,job:0,level:121},{race:'0',job:0,level:1}]){
   const result=await worker.fetch(request('POST',{action:'put',entry:{...base,data}}),{DB});
   assert.equal(result.status,400);assert.equal((await result.json()).reason,'invalid_character');
   assert.deepEqual(await sqliteRecords(DB),[]);
  }
  for(const length of [42001,46000]){
   const entry={...base,data:{...base.data,padding:'x'.repeat(length)}};
   const result=await worker.fetch(request('POST',{action:'put',entry}),{DB});
   assert.equal(result.status,413);assert.equal((await result.json()).reason,'build_too_large');
   assert.deepEqual(await sqliteRecords(DB),[]);
  }
  const valid={...base,data:{race:5,job:27,level:120}};
  const result=await worker.fetch(request('POST',{action:'put',entry:valid}),{DB});
  assert.equal(result.status,200);assert.deepEqual((await sqliteRecords(DB))[0].entry,valid);
 }finally{DB.close()}
});

test('SQLite: a full library refuses a new build while legitimate overwrite and retry remain valid',async()=>{
 const DB=sqliteDatabase();
 try{
  const rows=await seedCapacity(DB,200),before=await sqliteRecords(DB),newEntry=capacityEntry(201);
  const rejected=await worker.fetch(request('POST',{action:'put',entry:newEntry}),{DB});
  assert.equal(rejected.status,413);assert.equal((await rejected.json()).reason,'library_limit');
  assert.deepEqual(await sqliteRecords(DB),before);
  const updated={...rows[0],name:'Updated',at:5000};
  for(const entry of [updated,{...updated,createdAt:99999}]){
   const saved=await worker.fetch(request('POST',{action:'put',entry}),{DB});
   assert.equal(saved.status,200,await saved.text());
   const after=await sqliteRecords(DB);
   assert.equal(after.length,200);assert.deepEqual(after.find(row=>row.id===updated.id).entry,updated);
  }
  for(const [entry,reason] of [[{...updated,at:4999},'stale'],
   [{...updated,name:'Concurrent version'},'conflict']]){
   const rejected=await worker.fetch(request('POST',{action:'put',entry}),{DB});
   assert.equal(rejected.status,409);assert.equal((await rejected.json()).reason,reason);
  }
 }finally{DB.close()}
});

test('SQLite: a concurrent insert before the UPSERT cannot admit a 201st live build',async()=>{
 const DB=sqliteDatabase(),owner=await accountHash();
 try{
  const before=await seedCapacity(DB,199,{owner}),incoming=capacityEntry(200),rival=capacityEntry(201);
  DB.beforePut(()=>DB.seed(owner,rival.id,JSON.stringify(rival)));
  const result=await worker.fetch(request('POST',{action:'put',entry:incoming}),{DB});
  assert.equal(result.status,413,'The INSERT must enforce capacity itself');
  assert.equal((await result.json()).reason,'library_limit');
  const after=await sqliteRecords(DB);
  assert.equal(after.length,200);assert.equal(after.some(row=>row.id===incoming.id),false);
  for(const original of [...before,rival])assert.deepEqual(after.find(row=>row.id===original.id).entry,original);
 }finally{DB.close()}
});

test('SQLite: tombstones release capacity, but their reserved IDs cannot be resurrected',async()=>{
 const DB=sqliteDatabase();
 try{
  const rows=await seedCapacity(DB,200),removed=rows[0],incoming=capacityEntry(201);
  assert.equal((await worker.fetch(request('POST',{action:'delete',id:removed.id}),{DB})).status,200);
  const saved=await worker.fetch(request('POST',{action:'put',entry:incoming}),{DB});
  assert.equal(saved.status,200,await saved.text());
  const restored=await worker.fetch(request('POST',{action:'put',entry:{...removed,at:6000}}),{DB});
  assert.equal(restored.status,409);assert.equal((await restored.json()).reason,'deleted');
  const after=await sqliteRecords(DB);
  assert.equal(after.filter(row=>!row.deleted).length,200);
  assert.deepEqual(after.find(row=>row.id===removed.id),{id:removed.id,deleted:true,entry:null});
 }finally{DB.close()}
});

test('SQLite: account capacity is isolated and malformed live rows still occupy a slot',async()=>{
 const DB=sqliteDatabase(),owner=await accountHash(),foreignOwner=await accountHash(other);
 try{
  await seedCapacity(DB,200,{owner:foreignOwner});
  await seedCapacity(DB,198,{owner});
  const broken=capacityEntry(199),incoming=capacityEntry(200),foreignRival=capacityEntry(201);
  DB.seed(owner,broken.id,'{broken JSON');
  DB.beforePut(()=>DB.seed(foreignOwner,foreignRival.id,JSON.stringify(foreignRival)));
  const saved=await worker.fetch(request('POST',{action:'put',entry:incoming}),{DB});
  assert.equal(saved.status,200,await saved.text());
  const rejected=await worker.fetch(request('POST',{action:'put',entry:capacityEntry(202)}),{DB});
  assert.equal(rejected.status,413);assert.equal((await rejected.json()).reason,'library_limit');
  const after=await sqliteRecords(DB);
  assert.equal(after.length,200);
  assert.deepEqual(after.find(row=>row.id===broken.id),{id:broken.id,deleted:false,entry:null,unavailable:true});
  assert.equal(after.some(row=>row.id===foreignRival.id),false);
 }finally{DB.close()}
});

test('SQLite: a concurrent existing ID still passes through revision and creation-date guards at capacity',async()=>{
 const DB=sqliteDatabase(),owner=await accountHash();
 try{
  await seedCapacity(DB,199,{owner});
  const incoming=capacityEntry(200),concurrent={...incoming,at:100,createdAt:20};
  DB.beforePut(()=>DB.seed(owner,incoming.id,JSON.stringify(concurrent)));
  const saved=await worker.fetch(request('POST',{action:'put',entry:incoming}),{DB});
  assert.equal(saved.status,200,await saved.text());
  const after=await sqliteRecords(DB);
  assert.equal(after.length,200);
  assert.deepEqual(after.find(row=>row.id===incoming.id).entry,{...incoming,createdAt:20});
 }finally{DB.close()}
});

test('SQLite: a same-ID insert after the initial lookup must use revision rules instead of a stale capacity precheck',async()=>{
 const owner=await accountHash();
 for(const conflicting of [false,true]){
  const DB=sqliteDatabase();
  try{
   await seedCapacity(DB,199,{owner});
   const incoming=capacityEntry(200),concurrent={...incoming,
    ...(conflicting?{name:'Concurrent other version'}:{})};
   let interleaved=false;
   DB.afterLookup(()=>{interleaved=true;DB.seed(owner,concurrent.id,JSON.stringify(concurrent))});
   const response=await worker.fetch(request('POST',{action:'put',entry:incoming}),{DB});
   assert.equal(interleaved,true);
   assert.equal(response.status,conflicting?409:200,
    'An ID created after the lookup is an overwrite or retry, not a 201st record');
   if(conflicting)assert.equal((await response.json()).reason,'conflict');
   const after=await sqliteRecords(DB);
   assert.equal(after.length,200);
   assert.deepEqual(after.find(row=>row.id===concurrent.id).entry,concurrent);
  }finally{DB.close()}
 }
});

test('SQLite: existing integral JSON numbers retain the same safe date as the browser',async()=>{
 const DB=sqliteDatabase(),owner=await accountHash();
 try{
  for(const [index,[literal,expected]] of [
   ['0.0',0],['1e2',100],['9007199254740991.0',9007199254740991],
   ['100.5',undefined],['"100"',undefined],['null',undefined],
   ['9007199254740992',undefined]
  ].entries()){
   const id=(index+1).toString(16).repeat(32),base={id,name:'Prior JSON',at:10,
    data:{race:1,job:0,level:45}};
   const payload=JSON.stringify(base).slice(0,-1)+',"createdAt":'+literal+'}';
   DB.seed(owner,id,payload);
   const entry={...base,at:20};
   const response=await worker.fetch(request('POST',{action:'put',entry}),{DB});
   assert.equal(response.status,200,await response.text());
   const {records}=await(await worker.fetch(request('GET'),{DB})).json();
   assert.deepEqual(records.find(row=>row.id===id).entry,
    expected===undefined?entry:{...entry,createdAt:expected},literal);
  }
 }finally{DB.close()}
});
test('private D1 library save/list/delete/reload keeps records isolated by account session',async()=>{
 const DB=database(),entry={id:'a'.repeat(32),name:'Future 55',at:Date.now(),
  data:{race:3,job:0,level:55,points:{slash:90},equipment:{}}};
 const saved=await worker.fetch(request('POST',{action:'put',entry}),{DB});
 assert.equal(saved.status,200,await saved.text());
 const first=await worker.fetch(request('GET'),{DB});
 assert.equal(first.status,200);
 assert.equal(first.headers.get('access-control-allow-origin'),ORIGIN);
 assert.deepEqual((await first.json()).records[0].entry,entry);
 const foreign=await worker.fetch(request('GET',null,other),{DB});
 assert.deepEqual((await foreign.json()).records,[]);
 const removed=await worker.fetch(request('POST',{action:'delete',id:entry.id}),{DB});
 assert.equal(removed.status,200);
 const listing=await worker.fetch(request('GET'),{DB});
 assert.deepEqual((await listing.json()).records,[{id:entry.id,deleted:true,entry:null}]);
});
test('D1 library rejects invalid levels, IDs and tokens',async()=>{
 const DB=database(),entry={id:'a'.repeat(32),name:'No',at:100,
  data:{race:0,job:1,level:121}};
 assert.equal((await worker.fetch(request('POST',{action:'put',entry}),{DB})).status,400);
 assert.equal((await worker.fetch(request('GET',null,'bad'),{DB})).status,401);
 assert.equal((await worker.fetch(request('GET',null,guestKey),{DB})).status,401,
  'Legacy guest key must not fetch a saved-build library');
 assert.equal((await worker.fetch(request('POST',{action:'delete',id:'../../'}),{DB})).status,400);
});

test('private cloud roundtrip keeps legacy mastery format and numeric strings verbatim',async()=>{
 const DB=database();
 const old={race:0,job:16,level:45,masteryAuto:false,
  points:{benevolence:40},mastery:{benevolence:5}};
 const text={...old,masteryFormat:2,
  points:{benevolence:' +040.0 '},mastery:{benevolence:'025'}};
 for(const [index,data] of [old,text].entries()){
  const entry={id:String(index+1).repeat(32),name:'Legacy mastery '+index,at:100+index,data};
  const original=JSON.stringify(entry);
  const saved=await worker.fetch(request('POST',{action:'put',entry}),{DB});
  assert.equal(saved.status,200,await saved.text());
  const listed=await (await worker.fetch(request('GET'),{DB})).json();
  assert.deepEqual(listed.records.find(row=>row.id===entry.id)?.entry,entry);
  assert.equal(JSON.stringify(entry),original);
 }
 assert.deepEqual((await (await worker.fetch(request('GET',null,other),{DB})).json()).records,[],
  'Legacy payload compatibility cannot cross the account boundary');
});

test('deleted tombstones cannot push older active builds outside a 250-record window',async()=>{
 const DB=database(),liveId='f'.repeat(32);
 const source=readFileSync(new URL('../worker/index.js',import.meta.url),'utf8');
 assert.match(source,/ORDER BY \(deleted_at IS NOT NULL\), updated_at DESC/);
 assert.doesNotMatch(source,/FROM private_builds WHERE owner_hash=\? ORDER BY updated_at DESC LIMIT 250/);
 const entry={id:liveId,name:'Old but active',at:1,data:{race:1,job:0,level:55}};
 assert.equal((await worker.fetch(request('POST',{action:'put',entry}),{DB})).status,200);
 for(let i=0;i<275;i++){
  const id=i.toString(16).padStart(32,'0');
  assert.equal((await worker.fetch(request('POST',{action:'delete',id}),{DB})).status,200);
 }
 const result=await worker.fetch(request('GET'),{DB});
 assert.equal(result.status,200);
 const records=(await result.json()).records;
 assert.equal(records.length,276);
 assert.deepEqual(records.find(x=>x.id===liveId)?.entry,entry);
});

test('older and delayed saves cannot overwrite newer versions or resurrect deleted D1 rows',async()=>{
 const DB=database(),id='d'.repeat(32),data={race:1,job:0,level:55};
 const version=at=>({action:'put',entry:{id,name:'Timeline',at,data}});
 assert.equal((await worker.fetch(request('POST',version(100)),{DB})).status,200);
 assert.equal((await worker.fetch(request('POST',version(200)),{DB})).status,200);
 const stale=await worker.fetch(request('POST',version(150)),{DB});
 assert.equal(stale.status,409);assert.equal((await stale.json()).reason,'stale');
 let listing=await worker.fetch(request('GET'),{DB});
 assert.equal((await listing.json()).records.find(x=>x.id===id).entry.at,200);
 assert.equal((await worker.fetch(request('POST',{action:'delete',id}),{DB})).status,200);
 const late=await worker.fetch(request('POST',version(300)),{DB});
 assert.equal(late.status,409);assert.equal((await late.json()).reason,'deleted');
 listing=await worker.fetch(request('GET'),{DB});
 assert.equal((await listing.json()).records.find(x=>x.id===id).deleted,true);
});

test('equal timestamp concurrent writes are idempotent only for identical snapshots',async()=>{
 const DB=database(),id='e'.repeat(32),entry={id,name:'Version A',at:500,
  data:{race:1,job:0,level:55}};
 const send=payload=>worker.fetch(request('POST',{action:'put',entry:payload}),{DB});
 assert.equal((await send(entry)).status,200);
 assert.equal((await send(entry)).status,200,'Exact retry should remain safe');
 const conflict=await send({...entry,name:'Version B',data:{...entry.data,level:54}});
 assert.equal(conflict.status,409);
 assert.equal((await conflict.json()).reason,'conflict');
 const current=await worker.fetch(request('GET'),{DB});
 assert.deepEqual((await current.json()).records.find(x=>x.id===id).entry,entry);
 const newer=await send({...entry,name:'Version B',at:501});
 assert.equal(newer.status,200);
});

test('one broken D1 record cannot hide healthy saves or leak the corrupt payload',async()=>{
 const DB=database(),owner=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
  .then(bytes=>Buffer.from(bytes).toString('base64url'));
 const badId='1'.repeat(32),invalidId='2'.repeat(32),goodId='3'.repeat(32);
 const good={id:goodId,name:'Valid save',at:123,
  data:{race:1,job:3,level:55}};
 DB.seed(owner,badId,'{bad JSON');
 DB.seed(owner,invalidId,JSON.stringify({...good,id:'wrong'}));
 DB.seed(owner,goodId,JSON.stringify(good));
 const response=await worker.fetch(request('GET'),{DB});
 assert.equal(response.status,200);
 const data=(await response.json()).records;
 assert.deepEqual(data.find(x=>x.id===goodId),
  {id:goodId,deleted:false,entry:good});
 for(const id of [badId,invalidId]){
  assert.deepEqual(data.find(x=>x.id===id),
   {id,deleted:false,entry:null,unavailable:true});
 }
 assert.equal(JSON.stringify(data).includes('bad JSON'),false);
});

test('a malformed or incompatible D1 row cannot be replaced by a later PUT',async()=>{
 const DB=database();
 const owner=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
  .then(bytes=>Buffer.from(bytes).toString('base64url'));
 for(const [id,stored] of [
  ['8'.repeat(32),'{broken JSON'],
  ['9'.repeat(32),JSON.stringify({
   id:'wrong',name:'Wrong identity',at:20,data:{race:1,job:16,level:45}})],
  ['7'.repeat(32),JSON.stringify({
   id:'7'.repeat(32),name:'Invalid class',at:20,data:{race:1,job:99,level:45}})]
 ]){
  DB.seed(owner,id,stored);
  const incoming={id,name:'Future hero',at:300,
   data:{race:1,job:16,level:55}};
  const rejected=await worker.fetch(request('POST',{action:'put',entry:incoming}),{DB});
  assert.equal(rejected.status,409,id);
  const body=await rejected.json();
  assert.equal(body.reason,'unavailable');
  assert.equal(JSON.stringify(body).includes(stored),false,'No raw D1 payload disclosure');
  const after=await worker.fetch(request('GET'),{DB});
  assert.deepEqual((await after.json()).records.find(row=>row.id===id),
   {id,deleted:false,entry:null,unavailable:true},id);
 }
});
