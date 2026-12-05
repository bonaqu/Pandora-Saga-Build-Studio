import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
