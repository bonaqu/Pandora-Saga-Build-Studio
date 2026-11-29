import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scheduleCatalogPostMergeVerification} from
 '../scripts/catalog-fallback-auto-merge.mjs';
import {verifyPublishedPagesCatalog,PAGES_CATALOG_ROOT} from
 '../scripts/verify-pages-catalog.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sha='a'.repeat(40);
const snapshot='ps-aabbccdd00112233445566778899aabb';
const merge={ok:true,mergeSha:sha,snapshot,prNumber:990,
 branch:'catalog/snapshot-'+snapshot};
const makeResponse=(data,status=200)=>({ok:status>=200&&status<300,
 status,json:async()=>data});
test('reviewed catalog merge schedules Pages build AND separate read-only acceptance',async()=>{
 const calls=[];const token='test-token-long-enough';
 const fetched=async(url,options)=>{
  calls.push({url,method:options.method,headers:options.headers,body:options.body});
  if(url.endsWith('/git/ref/heads/bonaqu_projects'))
   return makeResponse({object:{sha}});
  return options.method==='POST'?makeResponse({},url.includes('/dispatches')?204:201):
   makeResponse({},404);
 };
 const result=await scheduleCatalogPostMergeVerification({
  result:merge,token,fetcher:fetched});
 assert.equal(result.ok,true);
 assert.deepEqual(result.requested,['Pages rebuild','read-only acceptance']);
 assert.equal(calls.length,3);
 assert.equal(calls[0].method,'GET');
 assert.ok(calls[1].url.endsWith('/pages/builds'));
 assert.equal(calls[1].method,'POST');
 assert.ok(calls[2].url.endsWith('/actions/workflows/live-readonly.yml/dispatches'));
 assert.deepEqual(JSON.parse(calls[2].body),{ref:'bonaqu_projects'});
 assert.ok(calls.every(c=>c.headers.Authorization==='Bearer '+token));
});
test('unverified or stale merge cannot request a Pages build',async()=>{
 let calls=0;const fetched=async(_url)=>{calls++;return makeResponse({object:{sha:'b'.repeat(40)}})};
 for(const wrong of [{...merge,ok:false},{...merge,mergeSha:'invalid'},
  {...merge,branch:'catalog/snapshot-ps-untrusted'},{...merge,prNumber:0}]){
  await assert.rejects(scheduleCatalogPostMergeVerification({
   result:wrong,token:'test-token-long-enough',fetcher:fetched}),
   /unverified catalog merge/);
 }
 assert.equal(calls,0);
 await assert.rejects(scheduleCatalogPostMergeVerification({
  result:merge,token:'test-token-long-enough',fetcher:fetched}),
  /no longer the current protected head/);
 assert.equal(calls,1);
});
test('a denied Pages build still dispatches the independent acceptance but is an error',async()=>{
 const methods=[];const fetched=async(url,options)=>{
  methods.push({url,method:options.method});
  if(options.method==='GET')return makeResponse({object:{sha}});
  return makeResponse({},url.includes('/pages/builds')?403:204);
 };
 await assert.rejects(scheduleCatalogPostMergeVerification({
  result:merge,token:'test-token-long-enough',fetcher:fetched}),/publication incomplete.*Pages rebuild/);
 assert.equal(methods.filter(x=>x.method==='POST').length,2);
});
test('public Pages verifies actual 17 supported source files, even if site version is unchanged',async()=>{
 const names=['meta','items','strings.en'];const source={
  meta:{counts:{items:1}},items:{'1':{name:'a'}},
  'strings.en':{locale:'en',items:{}}
 };
 const calls=[];let first=true;
 const fetcher=async(url,options)=>{
  calls.push({url,options});
  const name=url.slice(PAGES_CATALOG_ROOT.length).split('.json')[0];
  const value=name==='items'&&first?{changed:true}:structuredClone(source[name]);
  return makeResponse(value);
 };
 const result=await verifyPublishedPagesCatalog({
  names,loadLocal:name=>source[name],fetcher,attempts:3,intervalMs:0,
  delay:async()=>{first=false},onProgress:()=>{},clock:()=>123
 });
 assert.deepEqual(result,{ok:true,verified:3,attempts:2});
 assert.deepEqual(calls.map(x=>x.url),[
  PAGES_CATALOG_ROOT+'meta.json?verified=123',
  PAGES_CATALOG_ROOT+'items.json?verified=123',
  PAGES_CATALOG_ROOT+'strings.en.json?verified=123',
  PAGES_CATALOG_ROOT+'meta.json?verified=123',
  PAGES_CATALOG_ROOT+'items.json?verified=123',
  PAGES_CATALOG_ROOT+'strings.en.json?verified=123'
 ]);
 assert.ok(calls.every(x=>x.options.cache==='no-store'&&x.options.method==='GET'));
 assert.ok(calls.every(x=>x.options.redirect==='error'));
});
test('public Pages acceptance fails on HTML200, 404, stale JSON and missing datasets',async()=>{
 const local={meta:{counts:{items:2}},items:{'1':{n:'verified'}}};
 for(const scenario of [
  async()=>makeResponse({wrong:true}),
  async()=>makeResponse({},404),
  async()=>{throw Error('network offline')}
 ]){
  const logs=[],calls=[];
  await assert.rejects(verifyPublishedPagesCatalog({
   names:['meta','items'],loadLocal:name=>local[name],
   fetcher:async(url)=>{calls.push(url);return scenario()},
   attempts:2,intervalMs:0,delay:async()=>{},onProgress:x=>logs.push(x)
  }),/Public Pages catalog did not reach protected source/);
  assert.equal(calls.length,4);
  assert.ok(logs[0].includes('Awaiting public Pages JSON'));
 }
 await assert.rejects(verifyPublishedPagesCatalog({
  names:['../../../invalid'],fetcher:async()=>makeResponse({})}),
  /Invalid public catalog acceptance/);
});
test('workflow checks public Pages JSON before D1 parity and no unauthorized mutation',()=>{
 const yml=read('.github/workflows/live-readonly.yml');
 const wait=yml.indexOf('run: node scripts/wait-live-release.mjs');
 const pages=yml.indexOf('run: node scripts/verify-pages-catalog.mjs');
 const parity=yml.indexOf('run: npm run catalog:parity:live');
 assert.ok(wait>=0&&pages>wait&&parity>pages);
 const fallback=read('scripts/catalog-fallback-auto-merge.mjs');
 const schedule=fallback.indexOf('scheduleCatalogPostMergeVerification({result,token})');
 const retire=fallback.indexOf('const retired=await prune(');
 assert.ok(schedule>=0&&retire>schedule);
 const ymlMerge=read('.github/workflows/catalog-fallback-auto-merge.yml');
 assert.match(ymlMerge,/actions: write/);
 assert.match(ymlMerge,/pages: write/);
 assert.doesNotMatch(ymlMerge,/schedule:|cron:|wrangler d1/);
 const verifier=read('scripts/verify-pages-catalog.mjs');
 assert.doesNotMatch(verifier,/Authorization|Bearer |method:\s*['"]POST|method:\s*['"]PUT|wrangler/);
});

test('two different partial Pages revisions must never be accepted across polls',async()=>{
 const names=['meta','items'];
 const sources={meta:{counts:{items:1}},items:{'1':{name:'new'}}};
 let poll=0;
 const paths=[];
 const fetcher=async url=>{
  const name=url.slice(PAGES_CATALOG_ROOT.length).split('.json')[0];
  paths.push({name,poll});
  // First pass: meta is current, items stale. Next pass: items is current,
  // meta stale. Neither pass has a fully published catalog. The old
  // cross-attempt success cache incorrectly declared 2/2 here.
  const current=(poll===0&&name==='meta')||
   (poll===1&&name==='items');
  return makeResponse(current?structuredClone(sources[name]):{stale:true});
 };
 await assert.rejects(verifyPublishedPagesCatalog({
  names,loadLocal:name=>sources[name],fetcher,attempts:2,
  intervalMs:0,delay:async()=>{poll++},onProgress:()=>{}
 }),/Public Pages catalog did not reach protected source: meta/);
 assert.deepEqual(paths.map(x=>x.name),['meta','items','meta','items']);
 assert.deepEqual(paths.map(x=>x.poll),[0,0,1,1]);
});
test('a later complete Pages pass succeeds and rechecks every previously passing file',async()=>{
 const names=['meta','items'],old={meta:{v:1},items:{v:2}};
 let poll=0;const queried=[];
 const result=await verifyPublishedPagesCatalog({
  names,loadLocal:name=>old[name],
  attempts:3,intervalMs:0,delay:async()=>{poll++},
  onProgress:()=>{},
  fetcher:async url=>{
   const name=url.slice(PAGES_CATALOG_ROOT.length).split('.json')[0];
   queried.push({poll,name});
   return makeResponse(poll===0&&name==='items'?{stale:true}:old[name]);
  }
 });
 assert.equal(result.verified,2);
 assert.equal(result.attempts,2);
 assert.deepEqual(queried.map(x=>x.name),['meta','items','meta','items']);
});
