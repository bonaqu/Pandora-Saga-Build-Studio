import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {readFileSync} from 'node:fs';

const token='x'.repeat(43);
const domain='https://ps-build-studio-cloud.bonaqu.workers.dev';
const key='itemdesc.123';
const lockData=()=>({
 values:new Map(),
 prepare(sql){
  let args=[];
  return {
   bind(...values){args=values;return this},
   async first(){return{id:1}},
   async run(){
    if(sql.includes('ON CONFLICT(key) DO NOTHING')){
     const [key,value]=args;
     if(lock.values.has(key))return{meta:{changes:0}};
     lock.values.set(key,value);return{meta:{changes:1}};
    }
    if(sql.startsWith('UPDATE overrides SET value=')){
     const [value,_now,key,expected]=args;
     if(lock.values.get(key)!==expected||!lock.values.has(key))
      return{meta:{changes:0}};
     lock.values.set(key,value);return{meta:{changes:1}};
    }
    if(sql.startsWith('DELETE FROM overrides WHERE key=? AND value=?')){
     const [key,expected]=args;
     if(lock.values.get(key)!==expected||!lock.values.has(key))
      return{meta:{changes:0}};
     lock.values.delete(key);return{meta:{changes:1}};
    }
    if(sql.includes('INSERT INTO overrides')){
     const [key,value]=args;
     lock.values.set(key,value);return{meta:{changes:1}};
    }
    if(sql.startsWith('DELETE FROM overrides')){
     const [key]=args,exists=lock.values.delete(key);
     return{meta:{changes:exists?1:0}};
    }
    throw Error('Unexpected SQL '+sql);
   }
  };
 }
});
let lock;
const env=()=>({DB:(lock=lockData())});
const send=async (env,path,body,auth=token)=>{
 const response=await worker.fetch(new Request(domain+path,{
  method:'POST',headers:{Origin:'https://bonaqu.github.io',
   Authorization:'Bearer '+auth,'Content-Type':'application/json'},
  body:JSON.stringify(body)
 }),env);
 return{status:response.status,body:await response.json()};
};
const edit=(env,value,expectedValue)=>send(env,'/api/admin/override',{key,value,expectedValue});
const reset=(env,expectedValue)=>send(env,'/api/admin/reset',{key,expectedValue});

test('new client can atomically create an absent override exactly once',async()=>{
 const cloud=env();
 const [a,b]=await Promise.all([
  edit(cloud,'Owner A',null),edit(cloud,'Owner B',null)
 ]);
 assert.deepEqual([a.status,b.status].sort(),[200,409]);
 assert.equal(cloud.DB===undefined,false);
 assert.equal(lock.values.size,1);
 assert.equal(lock.values.get(key),a.status===200?'Owner A':'Owner B');
 assert.equal((a.status===409?a:b).body.code,'OWNER_EDIT_CONFLICT');
 assert.equal((a.status===200?a:b).body.conditional,true);
});

test('two tabs editing the same original version cannot overwrite one another',async()=>{
 const cloud=env();
 assert.equal((await edit(cloud,'Original',null)).status,200);
 const [a,b]=await Promise.all([
  edit(cloud,'Alice edited','Original'),edit(cloud,'Bob edited','Original')
 ]);
 assert.deepEqual([a.status,b.status].sort(),[200,409]);
 assert.equal(lock.values.get(key),a.status===200?'Alice edited':'Bob edited');
 assert.equal((await edit(cloud,'Next valid change',lock.values.get(key))).status,200);
 assert.equal(lock.values.get(key),'Next valid change');
});

test('reset against a stale version cannot erase a newer value',async()=>{
 const cloud=env();
 await edit(cloud,'First',null);
 await edit(cloud,'Second','First');
 const rejected=await reset(cloud,'First');
 assert.equal(rejected.status,409);
 assert.equal(rejected.body.code,'OWNER_EDIT_CONFLICT');
 assert.equal(lock.values.get(key),'Second');
 const accepted=await reset(cloud,'Second');
 assert.equal(accepted.status,200);
 assert.equal(accepted.body.deleted,true);
 assert.equal(accepted.body.conditional,true);
 assert.equal(lock.values.has(key),false);
 assert.equal((await reset(cloud,'Second')).status,409,
  'Repeated undo cannot delete a newly recreated record');
});

test('another tab changing the row between reset and write causes an explicit conflict',async()=>{
 const cloud=env();
 await edit(cloud,'Initial',null);
 const [a,b]=await Promise.all([
  reset(cloud,'Initial'),
  edit(cloud,'Edit after reset','Initial')
 ]);
 assert.deepEqual([a.status,b.status].sort(),[200,409]);
 if(a.status===200)assert.equal(lock.values.has(key),false);
 else assert.equal(lock.values.get(key),'Edit after reset');
});

test('stale browser clients cannot overwrite or reset a newer D1 record',async()=>{
 const cloud=env();
 assert.equal((await edit(cloud,'Protected change',null)).status,200);
 const put=value=>send(cloud,'/api/admin/override',{key,value});
 const deleted=()=>send(cloud,'/api/admin/reset',{key});
 for(const operation of [put('Old cached tab'),deleted()]){
  const result=await operation;
  assert.equal(result.status,428);
  assert.equal(result.body.code,'OWNER_CLIENT_UPDATE_REQUIRED');
 }
 assert.equal(lock.values.get(key),'Protected change');
 assert.equal((await edit(cloud,'Modern save','Protected change')).status,200);
 assert.equal((await reset(cloud,'Modern save')).status,200);
 assert.equal(lock.values.has(key),false);
});

test('untrusted preconditions and credentials fail closed without D1 mutations',async()=>{
 const cloud=env();
 for(const value of [42,false,{},[], 'X'.repeat(24001)]){
  const result=await edit(cloud,'Payload',value);
  assert.equal(result.status,400);
 }
 for(const value of [null,3,{},'X'.repeat(24001)]){
  const result=await reset(cloud,value);
  assert.equal(result.status,400);
 }
 const unauthorized=await send(cloud,'/api/admin/override',
  {key,value:'Should not exist',expectedValue:null},'invalid');
 assert.equal(unauthorized.status,401);
 assert.equal(lock.values.size,0);
});

test('runtime capabilities explicitly advertise compare-and-set support',async()=>{
 const response=await worker.fetch(new Request(domain+'/api/runtime-capabilities'),env());
 assert.equal(response.status,200);
 const capability=await response.json();
 assert.equal(capability.ownerOverrideCAS,true);
 assert.equal(capability.ownerOverrideCASRequired,true);
});


test('parallel admin CAS operations on independent keys never conflict or overwrite neighbors',async()=>{
 const cloud=env(),alpha='itemdesc.123',beta='itemdesc.124';
 const put=(key,value,expectedValue)=>send(cloud,'/api/admin/override',
  {key,value,expectedValue});
 const del=(key,expectedValue)=>send(cloud,'/api/admin/reset',
  {key,expectedValue});
 // Two independent owner fields must both be allowed through CAS.
 const created=await Promise.all([
  put(alpha,'Initial alpha',null),put(beta,'Initial beta',null)
 ]);
 assert.deepEqual(created.map(x=>x.status),[200,200]);
 assert.equal(lock.values.size,2);
 // A stale edit of alpha and a valid edit of beta happen concurrently.
 const edits=await Promise.all([
  put(alpha,'Stale alpha','Wrong prior text'),
  put(beta,'Updated beta','Initial beta')
 ]);
 assert.deepEqual(edits.map(x=>x.status),[409,200]);
 assert.equal(edits[0].body.code,'OWNER_EDIT_CONFLICT');
 assert.equal(lock.values.get(alpha),'Initial alpha');
 assert.equal(lock.values.get(beta),'Updated beta');
 // A valid undo of alpha leaves beta intact; a second reset cannot delete
 // anything newly written by another editor and returns an explicit 409.
 assert.equal((await del(alpha,'Initial alpha')).status,200);
 assert.equal((await del(alpha,'Initial alpha')).status,409);
 assert.equal(lock.values.has(alpha),false);
 assert.equal(lock.values.get(beta),'Updated beta');
 assert.equal((await del(beta,'Updated beta')).status,200);
 assert.equal(lock.values.size,0,'Every isolated temporary override is cleaned');
});

test('wrong-owner credentials cannot reset even an unrelated valid override',async()=>{
 const cloud=env();
 assert.equal((await edit(cloud,'Private description',null)).status,200);
 const forbidden=await send(cloud,'/api/admin/reset',
  {key,expectedValue:'Private description'},'not-a-valid-bearer');
 assert.equal(forbidden.status,401);
 assert.equal(lock.values.get(key),'Private description');
 assert.equal((await reset(cloud,'Private description')).status,200);
 assert.equal(lock.values.size,0);
});

test('real owner CAS client releases saving state after hung headers/JSON without replay',async()=>{
 const app=readFileSync(new URL('../pandora-studio-app.js',import.meta.url),'utf8');
 const start=app.indexOf('async function apiRequest(');
 const end=app.indexOf('\nfunction showAdmin()',start);
 assert.ok(start>=0&&end>start,'Owner request must stay independently testable');
 const gateHost={};
 Function('window',readFileSync(new URL('../pandora-studio-online-gate.js',
  import.meta.url),'utf8'))(gateHost);
 const create=fetcher=>Function('window','fetch','API','AbortSignal','activeOverride',
  'refreshOwnerUI','closeInlineEditor','updateAdminHint','lang',
  `let ownerWritePendingCount=0,ownerSaveError='',ownerSaveState='idle';
   let adminToken='bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',adminEditing=true,ownerEdits=[];
   `+app.slice(start,end)+`
   return {request:apiRequest,status:()=>({
    pending:ownerWritePendingCount,saveState:ownerSaveState,error:ownerSaveError})};`
 )( {PandoraStudioOnlineGate:gateHost.PandoraStudioOnlineGate},fetcher,
  'https://example.test',{timeout:ms=>{
   assert.ok(ms===30000||ms===22000,'One deadline covers owner request and JSON');
   return AbortSignal.timeout(35);
  }},()=>null,()=>{},()=>{},()=>{},'ru');
 const key='guideedit.book.summary.0',value='{"ru":"Здоровье"}';
 const positive=()=>({ok:true,status:200,json:async()=>({
  ok:true,conditional:true,key,value
 })});
 for(const stage of ['headers','json']){
  let calls=0,finishLate;
  const read=async (_url,init)=>{
   calls++;
   assert.equal(init.method,'POST');
   assert.equal(JSON.parse(init.body).expectedValue,null);
   assert.ok(init.signal);
   if(stage==='headers')return new Promise(resolve=>{finishLate=()=>resolve(positive())});
   return {ok:true,status:200,json:()=>new Promise(resolve=>{
    finishLate=()=>resolve({ok:true,conditional:true,key,value})
   })};
  };
  const client=create(read),keepAlive=setTimeout(()=>{},200);
  try{
   await assert.rejects(client.request('/api/admin/override',{key,value}),
    /Нет соединения с Cloudflare Worker/);
   assert.equal(calls,1,'An unconfirmed D1 owner POST must not retry');
   assert.equal(client.status().pending,0,'Saving spinner must end on timeout');
   assert.equal(client.status().saveState,'error');
   assert.match(client.status().error,/недоступен/);
   finishLate?.();
   await new Promise(resolve=>setImmediate(resolve));
   assert.equal(client.status().saveState,'error',
    'A late successful JSON response cannot turn an uncertain CAS into Saved');
  }finally{clearTimeout(keepAlive)}
 }
 const good=create(async()=>positive());
 assert.equal((await good.request('/api/admin/override',{key,value})).conditional,true);
 assert.deepEqual(good.status(),{pending:0,saveState:'saved',error:''});
 const malformed=create(async()=>null);
 await assert.rejects(malformed.request('/api/admin/override',{key,value}),
  /Нет соединения с Cloudflare Worker/);
 assert.equal(malformed.status().pending,0);
 assert.equal(malformed.status().saveState,'error',
  'A malformed Worker adapter must not leave a pending owner write forever');
});

test('D1 owner legacy Soul slots accept only canonical 0–3 with CAS and no invalid writes',async()=>{
 const cloud=env(),slotKey='itemslots.13041';
 const put=(value,expectedValue)=>send(cloud,'/api/admin/override',
  {key:slotKey,value,expectedValue});
 for(const bad of ['4','32','33','-1','1.5','01','3e0','true','NaN','',' 1','1 ','+1','1.0']){
  const result=await put(bad,null);
  assert.equal(result.status,400,'Reject '+JSON.stringify(bad));
  assert.equal(lock.values.size,0,'Invalid '+JSON.stringify(bad)+' must not write D1');
 }
 let previous=null;
 for(const good of ['0','1','2','3']){
  const saved=await put(good,previous);
  assert.equal(saved.status,200,'Accept '+good);
  assert.equal(lock.values.get(slotKey),good);
  previous=good;
 }
 assert.equal((await put('0','1')).status,409,'Stale CAS cannot overwrite valid Soul slots');
 assert.equal(lock.values.get(slotKey),'3');
 const restored=await send(cloud,'/api/admin/reset',{key:slotKey,expectedValue:'3'});
 assert.equal(restored.status,200);
 assert.equal(lock.values.size,0,'Explicit Undo should restore the D1 default');
});
