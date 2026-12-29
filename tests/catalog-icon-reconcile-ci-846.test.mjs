import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {permittedFiles,eligibleMirrorPR,retireMergedIconBranch,originalIconBranchName} from '../scripts/catalog-icon-reconcile-ci.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const repo='bonaqu/Pandora-Saga-Build-Studio';
const sha='1234567890abcdef1234567890abcdef12345678';
const mirrorFiles=[{filename:'assets/os-icon-manifest.json',status:'modified'},
 {filename:'assets/items/icons/I_018017_00.webp',status:'added'},
 {filename:'assets/items/icons/I_051036_00.webp',status:'added'},
 {filename:'assets/wiki/honor-victories.jpg',status:'added'}];
const pr={state:'open',draft:false,changed_files:mirrorFiles.length,
 head:{ref:'catalog/original-icons-'+sha.slice(0,12)+'-46279029355-1',sha,repo:{full_name:repo}},
 base:{ref:'bonaqu_projects',sha,repo:{full_name:repo}}};
const checks=['Studio quality checks','Chromium browser smoke'].map(name=>({
 name,head_sha:sha,event:'workflow_dispatch',status:'completed',conclusion:'success'}));
test('only canonical source WebP paths and icon manifest are eligible for automated publishing',()=>{
 assert.equal(permittedFiles(mirrorFiles.map(x=>x.filename)),true);
 for(const path of ['data/os/items.json','index.html',
  'assets/items/icons/../hack.webp','assets/items/icons/flag.png',
  'assets/icon-manifest.json','.github/workflows/quality.yml',
  'assets/souls/icons/☠.webp','assets/items/icons/I_1.webp/extra'])
  assert.equal(permittedFiles([...mirrorFiles.map(x=>x.filename),path]),false,path);
 assert.equal(permittedFiles([]),false);
 assert.equal(permittedFiles(['assets/os-icon-manifest.json','assets/os-icon-manifest.json']),false);
});
test('auto-merge requires trusted PR, original base and two exact SHA workflow dispatches',()=>{
 assert.equal(eligibleMirrorPR({pr,files:mirrorFiles,sourceSha:sha,
  currentBase:sha,checks}),true);
 assert.equal(eligibleMirrorPR({pr,files:mirrorFiles,sourceSha:sha,
  currentBase:'another-commit',checks}),false);
 assert.equal(eligibleMirrorPR({pr:{...pr,head:{...pr.head,sha:'modified'}},
  files:mirrorFiles,sourceSha:sha,currentBase:sha,checks}),false);
 assert.equal(eligibleMirrorPR({pr:{...pr,draft:true},files:mirrorFiles,
  sourceSha:sha,currentBase:sha,checks}),false);
 assert.equal(eligibleMirrorPR({pr,files:mirrorFiles,
  sourceSha:sha,currentBase:sha,checks:checks.slice(0,1)}),false);
 assert.equal(eligibleMirrorPR({pr,files:mirrorFiles,
  sourceSha:sha,currentBase:sha,checks:checks.map(x=>({...x,event:'pull_request'}))}),false);
 assert.equal(eligibleMirrorPR({pr:{...pr,changed_files:5},
  files:mirrorFiles,sourceSha:sha,currentBase:sha,checks}),false);
});
test('recover work only after live parity, with no cron and no need to mutate D1',()=>{
 const yml=read('.github/workflows/catalog-icon-reconcile.yml');
 assert.match(yml,/workflow_run:/);
 assert.match(yml,/workflow_run:[\s\S]*?branches:\s*\n\s*- bonaqu_projects/);
 assert.doesNotMatch(yml,/^\s*- Live Pages and Worker readiness/m,
  'Routine UI releases must not start a separate icon recovery runner');
 assert.match(yml,/workflow_dispatch:/);
 assert.match(yml,/mode:/);
 assert.match(yml,/inputs\.mode == 'new'/);
 assert.match(yml,/inputs\.mode == 'retry-404'/);
 const readiness=read('.github/workflows/live-readonly.yml');
 const parity=readiness.indexOf('run: npm run catalog:parity:live');
 const inspect=readiness.indexOf('run: node scripts/should-recover-original-icons.mjs');
 const trigger=readiness.indexOf('gh workflow run catalog-icon-reconcile.yml');
 assert.ok(parity>=0&&inspect>parity&&trigger>inspect,
  'Only fully verified catalog publication may dispatch the asset mirror');
 assert.match(readiness,/steps\.icons\.outputs\.needed == 'true'/);
 assert.match(readiness,/steps\.icons\.outcome == 'failure'/);
 assert.match(readiness,/actions: write/);
 assert.match(readiness,/-f mode=new/);
 assert.match(yml,/node scripts\/mirror-os-icons\.mjs --limit=90/);
 assert.match(yml,/node scripts\/mirror-os-icons\.mjs --retry-404/);
 assert.match(yml,/Manually recheck historical HTTP 404 originals/);
 assert.match(yml,/Verified catalog fallback auto-merge/);
 const ci=read('scripts/catalog-icon-reconcile-ci.mjs');
 assert.match(ci,/for\(let page=1;page<=6;page\+\+\)/);
 assert.match(ci,/files\?per_page=100&page=/);
 assert.match(yml,/npm run assets:audit/);
 assert.doesNotMatch(yml,/schedule:|cron:|wrangler d1/);
 assert.match(yml,/mirror-honor-victories/);
 const mirror=read('scripts/mirror-os-icons.mjs');
 assert.match(mirror,/const contentChanged=!prior\|\|meaningful\(prior\)!==meaningful\(manifest\)/);
 assert.match(mirror,/failures.get\(id\)==='HTTP 404'/);
 assert.match(mirror,/prioritizeIconRetries\(pending,known404,retryPriority,retrySeed\)/);
 assert.match(mirror,/GITHUB_RUN_ID/);
 assert.match(mirror,/some\(x=>x!=='HTTP 404'\)/);
 const app=read('pandora-studio-app.js');
 assert.match(app,/fetch\('\.\/assets\/os-icon-manifest\.json',\{cache:'no-store'\}\)/);
});

test('successful icon PR merge archives and retires only its exact trusted head',async()=>{
 const head='fedcba9876543210fedcba9876543210fedcba98';
 const branch='catalog/original-icons-'+sha.slice(0,12)+'-46279029355-1';
 const calls=[];
 const retired=await retireMergedIconBranch({token:'test-token',branch,
  headSha:head,baseSha:sha,prNumber:889,
  mergeResult:{merged:true,sha:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'},
  archiveDate:'2026-11-29',retirer:async args=>{
   calls.push(args);
   return {deleted:[branch],gone:[],archived:[{name:branch,sha:head}],
    failed:[],moved:[],skipped:[]};
  }});
 assert.deepEqual(retired.deleted,[branch]);
 assert.deepEqual(calls,[{token:'test-token',repo,
  ref:'refs/heads/bonaqu_projects',reviewed:{[branch]:head},
  archiveDate:'2026-11-29'}]);
});
test('icon branch retirement fails closed on unmerged, invalid, moved or active PR',async()=>{
 const head='fedcba9876543210fedcba9876543210fedcba98';
 const branch='catalog/original-icons-'+sha.slice(0,12)+'-46279029355-1';
 let calls=0;
 const retirer=async()=>{calls++;return {deleted:[],gone:[],failed:[],moved:[],skipped:[]}};
 const valid={token:'test-token',branch,baseSha:sha,headSha:head,
  prNumber:889,archiveDate:'2026-11-29',mergeResult:{merged:true},retirer};
 for(const invalid of [{mergeResult:{merged:false}},{headSha:'bad'},
  {baseSha:'bad'},{headSha:sha},{branch:'catalog/original-icons-else'},
  {prNumber:0},{token:''}]){
  await assert.rejects(retireMergedIconBranch({...valid,...invalid}),
   /Refusing to retire/);
 }
 assert.equal(calls,0,'No GitHub branch deletion may occur before an exact verified merge');
 for(const result of [
  {deleted:[],gone:[],failed:[],moved:[],skipped:[{name:branch}]},
  {deleted:[],gone:[],failed:[],moved:[{name:branch}],skipped:[]},
  {deleted:[],gone:[],failed:[{name:branch}],moved:[],skipped:[]},
  {deleted:[],gone:[],failed:[],moved:[],skipped:[]},
  {deleted:['another'],gone:[],failed:[],moved:[],skipped:[]}
 ]){
  await assert.rejects(retireMergedIconBranch({...valid,retirer:async()=>result}),
   /not safely retired/);
 }
 await retireMergedIconBranch({...valid,retirer:async()=>({
  deleted:[],gone:[branch],failed:[],moved:[],skipped:[]})});
});
test('verified icon merge schedules Pages and read-only checks before exact branch retirement',()=>{
 const ci=read('scripts/catalog-icon-reconcile-ci.mjs');
 const merge=ci.indexOf("if(merge?.merged!==true)throw Error");
 const retire=ci.indexOf('await retireMergedIconBranch({token,branch,headSha:head');
 const pages=ci.indexOf("await call('/pages/builds','POST',{})");
 const readOnly=ci.indexOf("await call('/actions/workflows/live-readonly.yml/dispatches'");
 assert.ok(merge>=0&&pages>merge&&readOnly>pages&&retire>readOnly);
});

test('original icon branches are unique for every trusted Actions run and rerun',()=>{
 const base={baseline:sha,runId:'46279029355',attempt:'1'};
 const first=originalIconBranchName(base);
 assert.equal(first,'catalog/original-icons-'+sha.slice(0,12)+'-46279029355-1');
 assert.notEqual(first,originalIconBranchName({...base,runId:'46279029356'}));
 assert.notEqual(first,originalIconBranchName({...base,attempt:'2'}));
 for(const invalid of [{runId:'0'},{runId:'NaN'},{attempt:'0'},
  {attempt:'bad'},{baseline:'broken'},{runId:'1/2'}])
  assert.throws(()=>originalIconBranchName({...base,...invalid}),/trusted GitHub Actions/);
 const source=read('scripts/catalog-icon-reconcile-ci.mjs');
 assert.match(source,/runId:process\.env\.GITHUB_RUN_ID,attempt:process\.env\.GITHUB_RUN_ATTEMPT/);
});
