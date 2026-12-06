import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../pandora-studio-app.js',import.meta.url),'utf8');
const start=app.indexOf('async function putCloudBuild(');
const end=app.indexOf('\nasync function loadCloudBuilds(){',start);
assert.ok(start>=0&&end>start,'Cloud status functions must be present in the application');
const implementations=app.slice(start,end);
function fixture(){
 const pending=[],statuses=[],toasts=[],acknowledged=[];
 let owner='account:alice_01';
 const request=payload=>new Promise((resolve,reject)=>pending.push({payload,resolve,reject}));
 const execute=Function('cloudLibraryRequest','libraryScopeId','reportCloudStatus',
  'showStudioToast','queueDelete','acknowledgeDelete','console',
  'let libraryChangeId=0;const cloudOperationsAllowed=()=>true;const window={PandoraAccountUI:{isLoggedIn:()=>true}};\n'+implementations+
  '\nreturn {putCloudBuild,deleteCloudBuild,bump:()=>++libraryChangeId};');
 const api=execute(request,()=>owner,message=>statuses.push(message),
  (...args)=>toasts.push(args),()=>{},id=>acknowledged.push(id),{warn(){}});
 return {...api,pending,statuses,toasts,acknowledged,switchOwner:id=>{owner=id}};
}

test('older PUT success cannot conceal a newer failed cloud save',async()=>{
 const h=fixture();
 const old=h.putCloudBuild({id:'old'});
 h.bump(); // user saved a newer version while old request is pending
 const newer=h.putCloudBuild({id:'new'});
 assert.equal(h.pending.length,2);
 h.pending[1].reject(new Error('Temporary cloud outage'));
 assert.equal(await newer,false);
 h.pending[0].resolve({ok:true});
 assert.equal(await old,true);
 assert.deepEqual(h.statuses,['Сохранено только в этом браузере · облако недоступно. Обнови библиотеку после восстановления соединения.']);
});

test('older PUT failure cannot hide the newer confirmed cloud save',async()=>{
 const h=fixture();
 const old=h.putCloudBuild({id:'old'});
 h.bump();
 const newer=h.putCloudBuild({id:'new'});
 h.pending[1].resolve({ok:true});
 assert.equal(await newer,true);
 h.pending[0].reject(new Error('Late old failure'));
 assert.equal(await old,false);
 assert.deepEqual(h.statuses,['Сохранено в облаке']);
});

test('late deletion confirmation still clears tombstone but does not mask a newer failed save',async()=>{
 const h=fixture();
 const deleting=h.deleteCloudBuild('old-id');
 assert.equal(h.pending.length,1);
 h.bump(); // another user mutation owns the current visible status
 const newer=h.putCloudBuild({id:'new'});
 h.pending[1].reject(new Error('Temporary cloud outage'));
 await newer;
 h.pending[0].resolve({ok:true});
 await deleting;
 assert.deepEqual(h.acknowledged,['old-id'],'successful deletion still clears the queue');
 assert.deepEqual(h.statuses,['Сохранено только в этом браузере · облако недоступно. Обнови библиотеку после восстановления соединения.']);
 assert.deepEqual(h.toasts,[],'stale deletion must not display a misleading success toast');
});

const permanentRejections=[
 {status:400,reason:'invalid_character',legacy:'Invalid character',
  copy:'Сохранено в браузере · проверь параметры героя и сохрани билд снова.'},
 {status:413,reason:'library_limit',legacy:'Library limit reached',
  copy:'Сохранено в браузере · облачная библиотека заполнена. Удали ненужный билд и обнови библиотеку.'},
 {status:413,reason:'build_too_large',legacy:'Build too large',
  copy:'Сохранено в браузере · этот билд слишком большой для облака.'},
 {status:413,reason:'build_too_large',legacy:'Library entry too large',
  copy:'Сохранено в браузере · этот билд слишком большой для облака.'}
];
test('permanent cloud rejection explains the actual reason, including a compatible older Worker',async()=>{
 for(const {status,reason,legacy,copy} of permanentRejections){
  for(const structured of [true,false]){
   const h=fixture(),saved=h.putCloudBuild({id:'rejected'});
   h.pending[0].reject(Object.assign(new Error(legacy),{
    httpStatus:status,...(structured?{reason}:{})}));
   assert.equal(await saved,false);
   assert.deepEqual(h.statuses,[copy]);
  }
 }
});

test('unknown responses do not falsely classify a network failure as a permanent rejection',async()=>{
 for(const details of [{httpStatus:413},
  {httpStatus:500,reason:'library_limit'},
  {httpStatus:400,reason:'build_too_large'},
  {httpStatus:413,reason:'unknown_reason'}]){
  const h=fixture(),saved=h.putCloudBuild({id:'unavailable'});
  h.pending[0].reject(Object.assign(new Error('Unrecognized response'),details));
  assert.equal(await saved,false);
  assert.deepEqual(h.statuses,['Сохранено только в этом браузере · облако недоступно. Обнови библиотеку после восстановления соединения.']);
 }
});

test('permanent rejections cannot overwrite a newer save status or leak across an account switch',async()=>{
 for(const {status,reason,legacy} of permanentRejections){
  for(const changedOwner of [true,false]){
   const h=fixture(),old=h.putCloudBuild({id:'old'});
   if(changedOwner)h.switchOwner('account:bob_02');else h.bump();
   const newer=h.putCloudBuild({id:'new'});
   h.pending[1].resolve({ok:true});assert.equal(await newer,true);
   h.pending[0].reject(Object.assign(new Error(legacy),{httpStatus:status,reason}));
   assert.equal(await old,false);
   assert.deepEqual(h.statuses,['Сохранено в облаке']);
  }
 }
});

const batchHost={PandoraAccountUI:{isLoggedIn:()=>true}};
for(const file of ['pandora-studio-build-library-merge.js','pandora-studio-ui-locale.js'])
 Function('window',readFileSync(new URL('../'+file,import.meta.url),'utf8'))(batchHost);
const batchA={id:'a'.repeat(32),name:'Historical invalid hero',at:10,createdAt:1,
 data:{race:1,job:null,level:45}};
const batchB={id:'b'.repeat(32),name:'Valid hero',at:20,createdAt:2,
 data:{race:1,job:0,level:45}};
const later=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});
 return {promise,resolve,reject}};
function batchFixture({rows=[batchA,batchB],remote=[],pendingDeletes=[],request}={}){
 const statuses=[],calls=[],queue=[...pendingDeletes],toasts=[];
 const body=app.slice(start,app.indexOf('\nconst controlGlyphIcon=',start));
 const formatter=app.slice(app.indexOf('function cloudStatusSource('),app.indexOf('function syncCloudStatusNode('));
 const api=Function('window','initial','statuses','request','queue','toasts',`
  let libraryChangeId=0,cloudLoadRequestId=0,builds=structuredClone(initial),
   activeBuildId=null,owner='account:review',gate=true,lang='ru',serial=12;
  const libraryScopeId=()=>owner,cloudOperationsAllowed=()=>gate,
   cloudLibraryRequest=request,queuedDeletes=()=>queue.slice(),queueDelete=()=>{},
   acknowledgeDelete=id=>queue.splice(queue.indexOf(id),1),persistBuilds=()=>true,
   refreshBuildsAfterCloudLoad=()=>{},showStudioToast=(...args)=>toasts.push(args),
   newId=()=> (++serial).toString(16).padStart(32,'0'),
   selectActiveBuild=id=>{activeBuildId=id},reportCloudStatus=value=>statuses.push(value),
   console={warn(){}};
  ${formatter}
  ${body}
  return {load:loadCloudBuilds,upload:entries=>uploadSharedBuildBatch(entries,owner,libraryChangeId),
   bump:()=>++libraryChangeId,switchOwner:value=>{owner=value},setGate:value=>{gate=value},
   language:value=>{lang=value},text:()=>cloudStatusText(statuses.at(-1)),
   rows:()=>structuredClone(builds)};
 `)(batchHost,rows,statuses,async payload=>{
  calls.push(payload||null);
  return request?request(payload,calls.length):payload?{ok:true}:{records:remote};
 },queue,toasts);
 return {...api,statuses,calls,queue,toasts};
}
test('refresh batch retains each failure reason in both completion orders and both locales',async()=>{
 for(const {status,reason,legacy,copy} of [...permanentRejections.slice(0,3),{
  status:503,reason:null,legacy:'Unavailable',copy:'Сохранено только в этом браузере · облако недоступно. Обнови библиотеку после восстановления соединения.'}]){
  for(const firstFails of [true,false]){
   const failed=firstFails?batchA.id:batchB.id;
   const h=batchFixture({request:async payload=>{
    if(!payload)return {records:[]};
    if(payload.entry.id===failed)throw Object.assign(Error(legacy),{httpStatus:status,reason});
    return {ok:true};
   }});
   await h.load();
   assert.match(h.text(),/1 из 2/);assert.ok(h.text().includes(copy));
   assert.equal(h.statuses.includes('Сохранено в облаке'),false,
    'A successful subset must never announce complete cloud success');
   h.language('en');
   assert.match(h.text(),/1 of 2/);assert.doesNotMatch(h.text(),/[А-Яа-яЁё]/);
   assert.ok(h.text().includes(batchHost.PandoraUILocale.ui(copy,'en')));
   assert.deepEqual(h.rows(),[batchA,batchB]);
  }
 }
});
test('shared imports use the same complete batch result and preserve a permanent reason',async()=>{
 const h=batchFixture({request:async payload=>{
  if(payload.entry.id===batchA.id)throw Object.assign(Error('Invalid character'),{
   httpStatus:400,reason:'invalid_character'});
  return {ok:true};
 }});
 await h.upload([batchA,batchB]);
 assert.match(h.text(),/1 из 2/);assert.match(h.text(),/проверь параметры героя/);
 assert.equal(h.statuses.includes('Сохранено в облаке'),false);
 h.language('en');assert.match(h.text(),/check the character details/);
});
test('a failed refresh retains distinct reasons without repeating the same failure copy',async()=>{
 const third={...batchB,id:'c'.repeat(32),createdAt:3};
 const h=batchFixture({rows:[batchA,batchB,third],request:async payload=>{
  if(!payload)return {records:[]};
  const capacity=payload.entry.id===batchB.id;
  throw Object.assign(Error(capacity?'Library limit reached':'Invalid character'),{
   httpStatus:capacity?413:400,reason:capacity?'library_limit':'invalid_character'});
 }});
 await h.load();assert.match(h.text(),/0 из 3/);
 assert.equal(h.text().split('проверь параметры героя').length-1,1);
 assert.match(h.text(),/облачная библиотека заполнена/);
 h.language('en');assert.match(h.text(),/0 of 3/);assert.doesNotMatch(h.text(),/[А-Яа-яЁё]/);
});
test('a complete refresh batch reports success after every outgoing PUT',async()=>{
 const h=batchFixture();await h.load();
 assert.equal(h.calls.filter(call=>call?.action==='put').length,2);
 assert.deepEqual(h.statuses,['Синхронизируем локальные изменения…','Сохранено в облаке']);
});
test('late batch PUT results cannot replace a newer GET, generation, account or closed gate',async()=>{
 for(const change of ['get','generation','owner','gate']){
  for(const rejected of [true,false]){
   const pending=later(),started=later();let gets=0;
   const h=batchFixture({request:async payload=>{
    if(!payload)return {records:++gets===1?[]:[batchA,batchB].map(entry=>({id:entry.id,entry}))};
    started.resolve();return pending.promise;
   }});
   const old=h.load();await started.promise;
   assert.equal(h.calls.filter(call=>call?.action==='put').length,1);
   if(change==='get')await h.load();
   if(change==='generation')h.bump();
   if(change==='owner')h.switchOwner('account:another');
   if(change==='gate')h.setGate(false);
   const before=structuredClone(h.statuses);
   if(rejected)pending.reject(Object.assign(Error('Invalid character'),{
    httpStatus:400,reason:'invalid_character'}));else pending.resolve({ok:true});
   await old;
   assert.deepEqual(h.statuses,before,change+' invalidates the batch display');
   assert.equal(h.calls.filter(call=>call?.action==='put').length,1,
    change+' must stop the old batch before another PUT');
  }
 }
});
test('refresh recovery and revocation notices cannot erase a failed outgoing save',async()=>{
 const conflict={id:'c'.repeat(32),name:'Conflict',at:200,data:{race:1,job:0,level:46}},
  cloud={...conflict,at:100,data:{...conflict.data,level:45}},
  unavailable='d'.repeat(32),deleted='e'.repeat(32);
 const h=batchFixture({rows:[batchA,batchB,conflict],pendingDeletes:[deleted],
  request:async payload=>{
   if(!payload)return {records:[{id:cloud.id,entry:cloud},
    {id:unavailable,unavailable:true,entry:null}]};
   if(payload.action==='delete')throw Error('Pending revocation');
   if(payload.entry.id===batchA.id)throw Object.assign(Error('Library limit reached'),{
    httpStatus:413,reason:'library_limit'});
   return {ok:true};
  }});
 await h.load();
 assert.match(h.text(),/1 из 2/);assert.match(h.text(),/облачная библиотека заполнена/);
 assert.match(h.text(),/локальные отличия/);assert.match(h.text(),/облачные билды недоступны/);
 assert.match(h.text(),/удаление некоторых ссылок ещё не подтверждено/);
 assert.equal(h.rows().filter(row=>row.localOnly===true).length,1);
 assert.deepEqual(h.calls.filter(call=>call?.action==='put').map(call=>call.entry.id),[batchA.id,batchB.id]);
 assert.deepEqual(h.queue,[deleted]);h.language('en');
 assert.doesNotMatch(h.text(),/[А-Яа-яЁё]/);assert.match(h.text(),/your cloud library is full/);
});

test('batch callers recheck context after the collector promise resolves',async()=>{
 for(const path of ['refresh','import'])for(const change of ['owner','generation','gate']){
  for(let depth=0;depth<8;depth++){
   const pending=later();
   const h=batchFixture({request:async payload=>!payload?{records:[]}:
    payload.entry.id===batchB.id?pending.promise:{ok:true}});
   const operation=path==='refresh'?h.load():h.upload([batchA,batchB]);
   await new Promise(resolve=>setImmediate(resolve));
   assert.equal(h.calls.filter(call=>call?.action==='put').length,2);
   pending.resolve({ok:true});
   let switched=Promise.resolve();
   for(let i=0;i<depth;i++)switched=switched.then(()=>{});
   const marker='New context '+path+' '+change+' '+depth;
   switched=switched.then(()=>{
    if(change==='owner')h.switchOwner('account:another');
    if(change==='generation')h.bump();
    if(change==='gate')h.setGate(false);
    h.statuses.push(marker);
   });
   await Promise.all([operation,switched]);
   assert.equal(h.statuses.at(-1),marker,'No stale display after the async collector boundary');
  }
 }
});
