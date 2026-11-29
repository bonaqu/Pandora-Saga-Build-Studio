import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ALLOWED_FILES,REPO,BASE,REQUIRED_WORKFLOWS,
 assessCatalogPullRequest,autoMergeFromEvent,verifyPublishedCatalogBeforeMerge} from '../scripts/catalog-fallback-auto-merge.mjs';
const snapshot='ps-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const sha='f'.repeat(40);
function fixtures(){
 const head={ref:'catalog/snapshot-'+snapshot,sha,repo:{full_name:REPO}};
 const event={repository:{full_name:REPO},workflow_run:{
  name:REQUIRED_WORKFLOWS[0],status:'completed',conclusion:'success',
  head_branch:head.ref,head_sha:sha,head_repository:{full_name:REPO}}};
 const pr={number:52,state:'open',draft:false,
  title:'catalog: reviewed game-data update ('+snapshot+')',
  changed_files:17,head,base:{ref:BASE,repo:{full_name:REPO}}};
 const files=ALLOWED_FILES.map(filename=>({filename,status:'modified'}));
 const runs=REQUIRED_WORKFLOWS.map(name=>({name,event:'pull_request',
  head_sha:sha,head_repository:{full_name:REPO},status:'completed',conclusion:'success'}));
 return {event,pr,files,runs};
}
test('exactly 17 JSON files and both CI suites allow an atomic merge',()=>{
 const a=fixtures();
 assert.equal(assessCatalogPullRequest(a).ok,true);
 assert.equal(ALLOWED_FILES.length,17);
});
test('reject changed source code, extra paths and duplicates',()=>{
 const a=fixtures();
 for(const files of [[...a.files,{filename:'worker/index.js',status:'modified'}],
  a.files.map((r,i)=>i===1?{...r,filename:'index.html'}:r),
  [...a.files.slice(0,3),a.files[0]]]){
  assert.equal(assessCatalogPullRequest({...a,files}).ok,false);
 }
});

test('one-data-file or a subset is enough: Git diffs omit unchanged JSON blobs',()=>{
 const a=fixtures();
 for(const count of [1,2,8,16,17]){
  const files=a.files.slice(0,count);
  const pr={...a.pr,changed_files:count};
  assert.equal(assessCatalogPullRequest({...a,files,pr}).ok,true);
 }
 const files=a.files.slice(0,2);
 assert.equal(assessCatalogPullRequest({...a,files}).ok,false,
  'GitHub-reported changed_files must match the complete inspected file list');
});
test('reject missing, failing and stale CI suites',()=>{
 const a=fixtures();
 assert.equal(assessCatalogPullRequest({...a,runs:a.runs.slice(0,1)}).ok,false);
 assert.equal(assessCatalogPullRequest({...a,runs:a.runs.map((r,i)=>
  i===1?{...r,conclusion:'failure'}:r)}).ok,false);
 assert.equal(assessCatalogPullRequest({...a,runs:a.runs.map(r=>({...r,head_sha:'0'.repeat(40)}))}).ok,false);
});
test('reject unexpected title, draft, outside repo and new head',()=>{
 const a=fixtures();
 assert.equal(assessCatalogPullRequest({...a,pr:{...a.pr,draft:true}}).ok,false);
 assert.equal(assessCatalogPullRequest({...a,pr:{...a.pr,title:'a'}}).ok,false);
 assert.equal(assessCatalogPullRequest({...a,event:{...a.event,
  repository:{full_name:'external/fork'}}}).ok,false);
 assert.equal(assessCatalogPullRequest({...a,pr:{...a.pr,head:{...a.pr.head,sha:'0'.repeat(40)}}}).ok,false);
});
test('integration route issues one conditional PUT only after both exact CI runs',async()=>{
 const a=fixtures(),paths=[],api='https://api.github.com';
 const fetcher=async(url,opts)=>{
  paths.push({url:url.slice(api.length),method:opts.method,body:opts.body});
  const path=url.slice(api.length);
  let data;
  if(path.includes('/pulls?'))data=[{number:a.pr.number}];
  else if(path.endsWith('/pulls/52'))data=a.pr;
  else if(path.includes('/pulls/52/files?'))data=a.files;
  else if(path.includes('/actions/runs?'))data={workflow_runs:a.runs};
  else if(path.endsWith('/pulls/52/merge'))data={merged:true,sha:'b'.repeat(40)};
  else throw Error('Unknown request '+path);
  return {ok:true,json:async()=>data};
 };
 const result=await autoMergeFromEvent({event:a.event,fetcher,token:'test-token-long-enough',
  catalogVerifier:async()=>({ok:true})});
 assert.equal(result.ok,true);
 assert.equal(result.headSha,sha,'The verified source SHA is used for branch retirement');
 assert.equal(result.branch,a.pr.head.ref,'Only the exact reviewed catalog branch is retired');
 assert.equal(paths.filter(x=>x.method==='PUT').length,1);
 const body=JSON.parse(paths.find(x=>x.method==='PUT').body);
 assert.equal(body.sha,sha);
 assert.equal(body.merge_method,'squash');
});
test('a red browser suite must never issue a merge request',async()=>{
 const a=fixtures(),paths=[];
 const fetcher=async(url,opts)=>{
  paths.push(opts.method);
  const p=url.split('github.com')[1];
  const data=p.includes('/pulls?')?[{number:52}]:
   p.endsWith('/pulls/52')?a.pr:
   p.includes('/pulls/52/files?')?a.files:
   {workflow_runs:a.runs.map((r,i)=>i===1?{...r,conclusion:'failure'}:r)};
  return {ok:true,json:async()=>data};
 };
 const result=await autoMergeFromEvent({event:a.event,fetcher,token:'test-token-long-enough',
  catalogVerifier:async()=>({ok:true})});
 assert.equal(result.ok,false);assert.ok(!paths.includes('PUT'));
});

test('exact 17-source parity checks both D1 snapshot and the final PR SHA before merge',async()=>{
 const a=fixtures(),urls=[];
 const fetcher=async url=>{
  urls.push(url);
  const isD1=url.includes('.workers.dev/api/catalog/');
  const name=url.split('/').pop().replace(/\.json$/,'');
  const expected=name==='stringsEn'?'strings.en':name;
  return {ok:true,
   headers:{get:key=>isD1?
    key==='x-ps-catalog'?'d1':key==='x-ps-catalog-snapshot'?snapshot:null:null},
   json:async()=>({name:expected,rows:[1,2,3]})};
 };
 const result=await verifyPublishedCatalogBeforeMerge({
  pr:a.pr,snapshot,fetcher});
 assert.deepEqual(result,{ok:true,verifiedDatasets:17});
 assert.equal(urls.length,35,'17 D1/GitHub pairs plus a final active D1 meta fence');
 assert.ok(urls.every(url=>url.includes(sha)||url.includes('/api/catalog/')));
});
test('D1 must remain the same snapshot and game data throughout PR parity',async()=>{
 const a=fixtures();
 const fetcher=async url=>{
  const live=url.includes('.workers.dev/api/catalog/');
  const name=url.split('/').pop().replace(/\.json$/,'');
  const changed=name==='skills'&&!live;
  return {ok:true,headers:{get:key=>live?
   key==='x-ps-catalog'?'d1':key==='x-ps-catalog-snapshot'?snapshot:null:null},
   json:async()=>({name,content:changed?'tampered':'trusted'})};
 };
 const result=await verifyPublishedCatalogBeforeMerge({pr:a.pr,snapshot,fetcher});
 assert.equal(result.ok,false);
 assert.match(result.reason,/differs from active D1/);
 const stale=await verifyPublishedCatalogBeforeMerge({
  pr:a.pr,snapshot,fetcher:async url=>({
   ok:true,headers:{get:key=>
    key==='x-ps-catalog'?'d1':
    key==='x-ps-catalog-snapshot'?'ps-newer-snapshot':null},
   json:async()=>({same:true})
  })});
 assert.equal(stale.ok,false);
 assert.match(stale.reason,/Active D1 revision has changed/);
});
test('even two green CI suites may never merge a PR whose D1 parity failed',async()=>{
 const a=fixtures(),methods=[];
 const fetcher=async(url,options)=>{
  methods.push(options.method);
  const path=url.split('github.com')[1];
  const result=path.includes('/pulls?')?[{number:52}]:
   path.endsWith('/pulls/52')?a.pr:
   path.includes('/pulls/52/files?')?a.files:
   {workflow_runs:a.runs};
  return {ok:true,json:async()=>result};
 };
 const result=await autoMergeFromEvent({
  event:a.event,fetcher,token:'test-token-long-enough',
  catalogVerifier:async()=>({ok:false,reason:'GitHub fallback differs from active D1'})});
 assert.equal(result.ok,false);
 assert.ok(!methods.includes('PUT'));
});

test('only catalog snapshot branches enqueue fallback workflow runs',()=>{
 const yml=readFileSync(new URL('../.github/workflows/catalog-fallback-auto-merge.yml',import.meta.url),'utf8');
 assert.match(yml,/workflow_run:[\s\S]*?branches:\s*\n\s*- 'catalog\/snapshot-ps-\*'/);
 assert.match(yml,/startsWith\(github\.event\.workflow_run\.head_branch, 'catalog\/snapshot-ps-'\)/);
 assert.doesNotMatch(yml,/schedule:|cron:/);
});

test('catalog fallback runner guards post-merge branch retirement by exact head',()=>{
 const script=readFileSync(new URL('../scripts/catalog-fallback-auto-merge.mjs',import.meta.url),'utf8');
 assert.match(script,/import \{prune\} from '\.\/prune-audited-branches\.mjs'/);
 assert.match(script,/reviewed:\{\[result\.branch\]:result\.headSha\}/);
 assert.match(script,/retired\.deleted\.length\+retired\.gone\.length!==1/);
 assert.match(script,/if\(result\.ok\)\{/);
});

test('catalog cannot merge if D1 moves after all 17 parity comparisons passed',async()=>{
 const a=fixtures();
 let metaReads=0,merges=0;
 const fetcher=async url=>{
  const isLive=url.includes('.workers.dev/api/catalog/');
  const isMeta=isLive&&url.endsWith('/meta.json');
  if(isMeta)metaReads++;
  const current=isMeta&&metaReads===2?'ps-another-snapshot':snapshot;
  return {ok:true,headers:{get:key=>
   isLive?(key==='x-ps-catalog'?'d1':
    key==='x-ps-catalog-snapshot'?current:null):null},
   json:async()=>({data:'unchanged'})};
 };
 const parity=await verifyPublishedCatalogBeforeMerge({
  pr:a.pr,snapshot,fetcher});
 assert.equal(metaReads,2);
 assert.equal(parity.ok,false);
 assert.match(parity.reason,/revision changed after catalog parity/);
 const gateway=async(url,options)=>{
  if(options.method==='PUT')merges++;
  const path=url.startsWith('https://api.github.com/')?
   url.slice('https://api.github.com'.length):'';
  if(path.includes('/pulls?'))return {ok:true,json:async()=>[{number:52}]};
  if(path.endsWith('/pulls/52'))return {ok:true,json:async()=>a.pr};
  if(path.includes('/pulls/52/files?'))return {ok:true,json:async()=>a.files};
  if(path.includes('/actions/runs?'))return {ok:true,json:async()=>({workflow_runs:a.runs})};
  return fetcher(url);
 };
 metaReads=0;
 const fromEvent=await autoMergeFromEvent({
  event:a.event,token:'test-token-long-enough',fetcher:gateway});
 assert.equal(fromEvent.ok,false);
 assert.match(fromEvent.reason,/revision changed after catalog parity/);
 assert.equal(merges,0,'No GitHub PUT after a changed D1 snapshot');
});
test('final D1 meta contents must match even when snapshot header looks unchanged',async()=>{
 const a=fixtures();let metaReads=0;
 const fetcher=async url=>{
  const live=url.includes('.workers.dev/api/catalog/');
  const meta=live&&url.endsWith('/meta.json');
  if(meta)metaReads++;
  return {ok:true,
   headers:{get:key=>live?(key==='x-ps-catalog'?'d1':
    key==='x-ps-catalog-snapshot'?snapshot:null):null},
   json:async()=>meta&&metaReads===2?{changed:true}:{data:'original'}
  };
 };
 const out=await verifyPublishedCatalogBeforeMerge({
  pr:a.pr,snapshot,fetcher});
 assert.equal(metaReads,2);
 assert.equal(out.ok,false);
 assert.match(out.reason,/metadata changed during catalog parity/);
});
test('a final D1 read failure must never allow auto-merge',async()=>{
 const a=fixtures();let metaReads=0;
 const fetcher=async url=>{
  const live=url.includes('.workers.dev/api/catalog/');
  if(live&&url.endsWith('/meta.json')&&++metaReads===2)
   throw Error('gateway offline');
  return {ok:true,headers:{get:key=>live?
   (key==='x-ps-catalog'?'d1':key==='x-ps-catalog-snapshot'?snapshot:null):null},
   json:async()=>({same:true})};
 };
 const out=await verifyPublishedCatalogBeforeMerge({pr:a.pr,snapshot,fetcher});
 assert.equal(out.ok,false);
 assert.match(out.reason,/Could not confirm final active D1 snapshot/);
});
