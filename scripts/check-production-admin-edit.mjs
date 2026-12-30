#!/usr/bin/env node
// Production acceptance for the *actual* admin override API and Cloudflare D1.
// Uses a disposable QA-only session injected with the repository's existing
// Cloudflare service token. Does not know or use the owner's password/token.
// NEVER inspect user accounts, real sessions, saved builds, or catalog records.
// Default mode uses only isolated random keys. The separate one-shot cover
// acceptance is tied to a single approved release and an initially empty key.
import {readFileSync,writeFileSync,existsSync,unlinkSync} from 'node:fs';
import {validWikiCover,WIKI_COVER_KEY} from '../worker/pandora-studio-wiki-cover.js';
import {randomBytes,createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';

const API='https://ps-build-studio-cloud.bonaqu.workers.dev';
const ORIGIN='https://bonaqu.github.io';
const DB_NAME='ps-build-studio-db';
const ACCOUNT='57ac934cd0f0a7f5e8533177d612f893';
const DATABASE='0f8fbcd8-be06-414c-844b-a2091fdf6784';
const workerDir=resolve(dirname(fileURLToPath(import.meta.url)),'../worker');

function ready(){
 assert.equal(process.env.CLOUDFLARE_ACCOUNT_ID,ACCOUNT,
  'Production acceptance requires the exact reviewed Cloudflare account');
 assert.equal(process.env.PS_D1_DATABASE_ID,DATABASE,
  'Production acceptance requires the existing exact D1 UUID');
 assert.ok(process.env.CLOUDFLARE_API_TOKEN,
  'Cloudflare CI token is unavailable; no production writes permitted');
 assert.equal(process.argv.length,3);
 if(process.argv[2]==='--isolated-authorized')return;
 assert.ok(['--cover-1149','--restore-1149'].includes(process.argv[2]));
 const env=process.env;
 assert.equal(env.GITHUB_ACTIONS,'true');
 assert.equal(env.GITHUB_REPOSITORY,'bonaqu/Pandora-Saga-Build-Studio');
 assert.equal(env.GITHUB_REF,'refs/heads/bonaqu_projects');
 assert.equal(env.GITHUB_EVENT_NAME,'push');
 assert.equal(env.GITHUB_RUN_ATTEMPT,'1');
 const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 assert.equal(event.before,'38cac6a053dbb8f3b80705cfda9d28d365ddd688');
 assert.equal(event.after,env.GITHUB_SHA);
 assert.equal(JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url))).release,'2026.12.30.1149');
 assert.ok(env.RUNNER_TEMP);
}
function escapeSql(value){return "'"+String(value).replaceAll("'","''")+"'";}
function query(sql){
 const run=spawnSync('npx',['--yes','wrangler@4','d1','execute',DB_NAME,
  '--remote','--json','--command',sql],{
  cwd:workerDir,encoding:'utf8',timeout:75000,maxBuffer:1024*1024,
  env:process.env
 });
 if(run.status!==0)throw Error('Cloudflare D1 QA query failed (no secrets logged)');
 let data;
 try{data=JSON.parse(run.stdout.trim());}
 catch{throw Error('D1 query did not return valid JSON');}
 assert.ok(Array.isArray(data),'Unexpected D1 JSON response');
 const rows=data[0]?.results;
 assert.ok(Array.isArray(rows),'Missing D1 query results');
 return rows;
}
async function call(method,path,bearer,payload){
 const response=await fetch(API+path,{
  method,
  headers:{Origin:ORIGIN,'Content-Type':'application/json',
   ...(bearer?{Authorization:'Bearer '+bearer}:{})},
  ...(payload?{body:JSON.stringify(payload)}:{}),
  redirect:'error',signal:AbortSignal.timeout(20000)
 });
 const data=await response.json().catch(()=>null);
 assert.equal(response.headers.get('access-control-allow-origin'),ORIGIN,
  'The production Worker CORS policy does not match Pages');
 return {status:response.status,data};
}
function expect(response,status,context){
 assert.equal(response.status,status,
  context+': HTTP '+response.status+' / expected '+status+
   ' ('+String(response.data?.code||'no-code')+')');
 return response.data;
}
// The receipt never contains credentials. On interrupted runs the final
// Actions step may undo only this exact, validated public image by CAS.
const receipt=()=>resolve(process.env.RUNNER_TEMP,'cover-'+process.env.GITHUB_RUN_ID+'.json');
const readCover=()=>query('SELECT value FROM overrides WHERE key='+escapeSql(WIKI_COVER_KEY))[0]?.value??null;
function restoreCover(){
 if(!existsSync(receipt()))return;
 const value=readFileSync(receipt(),'utf8');
 assert.ok(validWikiCover(value));
 if(readCover()===value){
  query('DELETE FROM overrides WHERE key='+escapeSql(WIKI_COVER_KEY)+' AND value='+escapeSql(value));
  assert.ok(readCover()!==value,'Emergency cover cleanup failed');
  console.log('Emergency cleanup removed the exact temporary picture.');
 }
 unlinkSync(receipt());
}
async function publicCover(){
 const data=expect(await call('GET','/api/overrides',null),200,'Public cover readback');
 assert.ok(data?.values&&typeof data.values==='object'&&!Array.isArray(data.values));
 return data.values[WIKI_COVER_KEY]??null;
}
async function checkCover(bearer){
 const {chromium}=await import('playwright');
 const {verifyCoverUI}=await import('./check-live-wiki-cover.mjs');
 const {HOME,PATH,LANG}=process.env;
 const browser=await chromium.launch({env:{HOME,PATH,LANG:LANG||'C.UTF-8'}});
 try{
  await verifyCoverUI({browser,publicValue:publicCover,readD1:readCover,
   async verifiedSession(){
    const status=expect(await call('POST','/api/admin/catalog/status',bearer,{}),200,'QA session');
    return Boolean(status?.active);
   },
   arm(value){writeFileSync(receipt(),value,{flag:'wx',mode:0o600})},
   async send(route){
    // Identical browser payload, real production response. Never forward a
    // service credential to the page or follow a redirect with the QA token.
    try{
     const response=await route.fetch({headers:{...route.request().headers(),
      authorization:'Bearer '+bearer},maxRedirects:0,timeout:14000});
     if(![200,409].includes(response.status()))return route.abort();
     await route.fulfill({response});
    }catch{await route.abort().catch(()=>{})}
   }});
  unlinkSync(receipt());
 }finally{
  try{restoreCover()}finally{await browser.close()}
 }
}
async function run(){
 ready();
 if(process.argv[2]==='--restore-1149')return restoreCover();
 const cover=process.argv[2]==='--cover-1149';
 // Both sessions and records are generated per invocation. No real admin
 // account, game record or saved player build is read or changed.
 const nonce=randomBytes(14).toString('hex');
 const bearer=randomBytes(32).toString('base64url');
 const secondBearer=randomBytes(32).toString('base64url');
 const sessionHash=createHash('sha256').update(bearer).digest('base64url');
 const secondSessionHash=createHash('sha256').update(secondBearer).digest('base64url');
 const key='guideedit.book.qa.owner-copy-'+nonce;
 const other='guideedit.book.qa.peer-copy-'+nonce;
 const first=JSON.stringify({ru:'Временная QA-надпись',en:'Disposable QA caption'});
 const second=JSON.stringify({ru:'Изменённая QA-надпись',en:'Updated disposable QA caption'});
 const third=JSON.stringify({ru:'Другой ответ QA',en:'Competing disposable QA caption'});
 const peer=JSON.stringify({ru:'Соседняя QA-надпись',en:'Independent QA caption'});
 const expires=Date.now()+300000;
 const sqlKey=escapeSql(key),sqlOther=escapeSql(other);
 const qaCount=()=>query('SELECT COUNT(*) AS count FROM overrides WHERE key IN ('+
  sqlKey+','+sqlOther+')')[0]?.count;
 const readValue=record=>query('SELECT value FROM overrides WHERE key='+escapeSql(record))[0]?.value;
 const assertConflict=(response,context)=>{
  expect(response,409,context);
  assert.equal(response.data?.code,'OWNER_EDIT_CONFLICT',context+' must identify CAS collision');
 };
 if(cover){
  const capabilities=expect(await call('GET','/api/runtime-capabilities',null),200,'Worker');
  assert.ok(capabilities.wikiCoverEditing&&capabilities.ownerOverrideCASRequired);
  assert.ok(await publicCover()===null&&readCover()===null,'Expected the original seal');
  console.log('Production D1: one temporary cover via Pages, two guests, then restore seal.');
 }else console.log('Production D1: isolated dual-session CAS acceptance begins (two disposable captions).');
 try{
  const health=await call('GET','/api/health',null);
  assert.equal(health.status,200,'Production Worker health');
  assert.equal(health.data?.storage,'d1','Expected D1-backed production Worker');
  if(!cover)assert.equal(qaCount(),0,'QA records unexpectedly preexist');
  // Two separate, temporary auth sessions simulate conflicting editor tabs
  // without using or inspecting the owner's credentials.
  query('INSERT INTO sessions(token_hash,expires) VALUES ('+
   escapeSql(sessionHash)+','+expires+')');
  if(cover)return await checkCover(bearer);
  query('INSERT INTO sessions(token_hash,expires) VALUES ('+
   escapeSql(secondSessionHash)+','+expires+')');

  expect(await call('POST','/api/admin/override',bearer,{
   key,value:first,expectedValue:null}),200,'Create editable caption');
  expect(await call('POST','/api/admin/override',secondBearer,{
   key:other,value:peer,expectedValue:null}),200,'Create independent QA caption');
  const publicCopy=expect(await call('GET','/api/overrides',null),
   200,'Public readback of bilingual QA captions');
  assert.equal(publicCopy.values?.[key],first,'RU/EN readback mismatch');
  assert.equal(publicCopy.values?.[other],peer,'Independent readback mismatch');
  assertConflict(await call('POST','/api/admin/override',secondBearer,{
   key,value:second,expectedValue:null}),'Stale create cannot replace existing caption');

  // Both sessions hold the same old value. Exactly one atomic writer wins;
  // the other must receive HTTP 409, with no silent clobber.
  const contenders=await Promise.all([
   call('POST','/api/admin/override',bearer,{key,value:second,expectedValue:first}),
   call('POST','/api/admin/override',secondBearer,{key,value:third,expectedValue:first})
  ]);
  assert.deepEqual(contenders.map(result=>result.status).sort((a,b)=>a-b),[200,409],
   'Exactly one competing editor must win atomic CAS');
  const winner=contenders[0].status===200?second:third;
  const losing=contenders.find(response=>response.status===409);
  assertConflict(losing,'Concurrent stale editor');
  assert.equal(readValue(key),winner,'D1 persisted a value other than the winning edit');
  assert.equal(readValue(other),peer,'Concurrent edit touched independent QA caption');
  const afterRace=expect(await call('GET','/api/overrides',null),
   200,'Readback after concurrent requests');
  assert.equal(afterRace.values?.[key],winner);
  assert.equal(afterRace.values?.[other],peer);

  assertConflict(await call('POST','/api/admin/reset',secondBearer,{
   key,expectedValue:first}),'Stale Undo must not delete winner');
  assertConflict(await call('POST','/api/admin/override',secondBearer,{
   key,value:first,expectedValue:first}),'Stale update must not revert winner');
  expect(await call('POST','/api/admin/override',secondBearer,{
   key,value:first}),428,'Outdated client cannot omit expectedValue');
  assert.equal(readValue(key),winner,'Failed conflict attempts changed saved value');
  assert.equal(readValue(other),peer,'Failed conflict attempts touched other QA key');

  expect(await call('POST','/api/admin/reset',bearer,{
   key,expectedValue:winner}),200,'Undo exact winning value');
  assertConflict(await call('POST','/api/admin/reset',secondBearer,{
   key,expectedValue:winner}),'Repeated stale Undo after reset');
  assert.equal(readValue(other),peer,'Undo changed the independent QA caption');
  expect(await call('POST','/api/admin/reset',secondBearer,{
   key:other,expectedValue:peer}),200,'Reset independent QA caption');
  assertConflict(await call('POST','/api/admin/reset',bearer,{
   key:other,expectedValue:peer}),'Repeated stale independent reset');
  assert.equal(qaCount(),0,'D1 retained a QA caption after both resets');
  const emptyCopy=expect(await call('GET','/api/overrides',null),
   200,'Public readback after reset');
  assert.equal(Object.hasOwn(emptyCopy.values||{},key),false);
  assert.equal(Object.hasOwn(emptyCopy.values||{},other),false);
  console.log('PASS: real D1 create, two sessions, concurrent 200/409 CAS, independent key, Undo and stale reset.');
 }finally{
  // The cover check has no caption writes and uses only the first session.
  // Failed requests are never counted as successful editorial writes.
  let cleaned=false;
  for(let attempt=0;attempt<3&&!cleaned;attempt++){
   try{
    query('DELETE FROM sessions WHERE token_hash='+escapeSql(sessionHash));
    if(!cover){
     query('DELETE FROM overrides WHERE key='+sqlKey);
     query('DELETE FROM overrides WHERE key='+sqlOther);
     query('DELETE FROM sessions WHERE token_hash='+escapeSql(secondSessionHash));
     assert.equal(qaCount(),0,'Temporary QA overrides remain');
    }
    const sessions=query('SELECT COUNT(*) AS count FROM sessions WHERE token_hash IN ('+
     escapeSql(sessionHash)+','+escapeSql(secondSessionHash)+')');
    assert.equal(sessions[0]?.count,0,'Temporary QA admin sessions remain');
    cleaned=true;
   }catch(error){
    console.error('QA cleanup attempt '+(attempt+1)+' failed; retrying');
   }
  }
  if(!cleaned)throw Error('Production QA cleanup incomplete; inspect only disposable QA namespace');
  if(cover)console.log('PASS: temporary QA session removed.');
  else console.log('PASS: both D1 QA captions and both temporary sessions removed.');
 }
}
run().catch(error=>{
 console.error('Production D1 admin QA FAILED:',String(error.message).split('\n')[0].slice(0,180));
 process.exitCode=1;
});
