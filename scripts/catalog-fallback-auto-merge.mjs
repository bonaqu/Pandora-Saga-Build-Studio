/**
 * GitHub Actions-only automatic merge of trusted D1 catalog fallback PRs.
 * Read-only until both official PR suites have succeeded on the exact head.
 * Nothing in a PR branch is executed by this privileged workflow.
 */
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {prune} from './prune-audited-branches.mjs';

export const REPO='bonaqu/Pandora-Saga-Build-Studio';
export const BASE='bonaqu_projects';
export const SOURCE_NAMES=Object.freeze([
 'meta','classes','skills','items','souls','monsters','drops','maps','instances',
 'racialPassives','itemForth','unison','trades','tables','expertise','chests','strings.en'
]);
export const ALLOWED_FILES=Object.freeze(SOURCE_NAMES.map(name=>'data/os/'+name+'.json'));
export const REQUIRED_WORKFLOWS=Object.freeze(['Studio quality checks','Chromium browser smoke']);
const branchPattern=/^catalog\/snapshot-(ps-[a-z0-9-]{8,64})$/;
const exactObject=value=>value&&typeof value==='object'&&!Array.isArray(value);

export function assessCatalogPullRequest({event,pr,files,runs}){
 const trigger=event?.workflow_run;
 const snapshot=branchPattern.exec(String(pr?.head?.ref||''))?.[1];
 if(trigger?.conclusion!=='success'||trigger?.status!=='completed'||
  !REQUIRED_WORKFLOWS.includes(trigger?.name))
  return {ok:false,reason:'Not a successful catalog CI completion'};
 if(event?.repository?.full_name!==REPO||trigger?.head_repository?.full_name!==REPO)
  return {ok:false,reason:'Workflow originated outside the trusted repository'};
 if(pr?.state!=='open'||pr?.draft||!snapshot||pr.base?.ref!==BASE||
  pr.base?.repo?.full_name!==REPO||pr.head?.repo?.full_name!==REPO||
  !Number.isSafeInteger(pr.number)||pr.number<1)
  return {ok:false,reason:'Not an open trusted catalog-only PR'};
 if(trigger.head_branch!==pr.head.ref||trigger.head_sha!==pr.head.sha)
  return {ok:false,reason:'The PR head differs from the completed CI revision'};
 if(pr.title!=='catalog: reviewed game-data update ('+snapshot+')')
  return {ok:false,reason:'Unexpected PR identity'};
 if(!Array.isArray(files)||files.length<1||files.length>ALLOWED_FILES.length||
  pr.changed_files!==files.length||
  new Set(files.map(row=>row?.filename)).size!==files.length||
  files.some(row=>!ALLOWED_FILES.includes(row?.filename)||
   !['modified','added'].includes(row.status)))
  return {ok:false,reason:'Changes are not exactly the 17 approved catalog JSON files'};
 if(!Array.isArray(runs)||!REQUIRED_WORKFLOWS.every(name=>
  runs.some(run=>run?.name===name&&run?.event==='pull_request'&&
   run?.head_sha===pr.head.sha&&run?.head_repository?.full_name===REPO&&
   run?.status==='completed'&&run?.conclusion==='success')))
  return {ok:false,reason:'Both required PR suites must pass on the exact head SHA'};
 return {ok:true,snapshot,prNumber:pr.number,headSha:pr.head.sha};
}

// The exact published D1 snapshot, not merely 17 well-formed JSON files,
// must be the content that GitHub merges. Prevent stale or manually altered
// catalog-only PRs from silently replacing the server's active backup.
export async function verifyPublishedCatalogBeforeMerge({pr,snapshot,fetcher=fetch}={}){
 if(!/^ps-[a-z0-9-]{8,64}$/.test(String(snapshot||''))||
  !/^[a-f0-9]{40}$/.test(String(pr?.head?.sha||'')))
  return {ok:false,reason:'Invalid snapshot or GitHub PR revision'};
 let checked=0,firstMeta=null;
 for(let i=0;i<SOURCE_NAMES.length;i+=4){
  const group=SOURCE_NAMES.slice(i,i+4);
  const reports=await Promise.all(group.map(async name=>{
   try{
    const d1Name=name==='strings.en'?'stringsEn':name;
    const published='https://ps-build-studio-cloud.bonaqu.workers.dev/api/catalog/'+d1Name+'.json';
    const archive='https://raw.githubusercontent.com/'+REPO+'/'+pr.head.sha+
     '/data/os/'+name+'.json';
    const [live,github]=await Promise.all([
     fetcher(published,{cache:'no-store',signal:AbortSignal.timeout(20000)}),
     fetcher(archive,{cache:'no-store',signal:AbortSignal.timeout(20000)})
    ]);
    if(!live?.ok||!github?.ok)return {ok:false,reason:'Game catalog source is unavailable: '+name};
    if(live.headers?.get('x-ps-catalog')!=='d1'||
       live.headers?.get('x-ps-catalog-snapshot')!==snapshot)
     return {ok:false,reason:'Active D1 revision has changed: '+name};
    const [active,file]=await Promise.all([live.json(),github.json()]);
    if(!isDeepStrictEqual(active,file))
     return {ok:false,reason:'GitHub fallback differs from active D1: '+name};
    if(name==='meta')firstMeta=active;
    return {ok:true,name};
   }catch(error){
    return {ok:false,reason:'Could not verify active D1 against GitHub: '+name+
     ' ('+String(error?.message||error).slice(0,100)+')'};
   }
  }));
  const failed=reports.find(report=>!report.ok);
  if(failed)return failed;
  checked+=reports.length;
 }
 // The 17 dataset comparisons span multiple HTTP groups. D1 may publish a
 // newer snapshot while this audit is running, so fence the merge by rereading
 // active D1 *after* the final dataset. The immutable snapshot provenance and
 // the actual meta object must still equal the first verified source.
 try{
  const final=await fetcher(
   'https://ps-build-studio-cloud.bonaqu.workers.dev/api/catalog/meta.json',
   {cache:'no-store',signal:AbortSignal.timeout(20000)}
  );
  if(!final?.ok||final.headers?.get('x-ps-catalog')!=='d1'||
     final.headers?.get('x-ps-catalog-snapshot')!==snapshot)
   return {ok:false,reason:'Active D1 revision changed after catalog parity'};
  if(!isDeepStrictEqual(firstMeta,await final.json()))
   return {ok:false,reason:'Published D1 metadata changed during catalog parity'};
 }catch(error){
  return {ok:false,reason:'Could not confirm final active D1 snapshot ('+
   String(error?.message||error).slice(0,100)+')'};
 }
 return {ok:true,verifiedDatasets:checked};
}

const qs=params=>new URLSearchParams(params).toString();
export async function autoMergeFromEvent({event,fetcher=fetch,token,
 catalogVerifier=verifyPublishedCatalogBeforeMerge,apiBase='https://api.github.com'}){
 const run=event?.workflow_run;
 if(!branchPattern.test(String(run?.head_branch||''))||
    event?.repository?.full_name!==REPO||
    run?.head_repository?.full_name!==REPO||
    run?.status!=='completed'||run?.conclusion!=='success'||
    !REQUIRED_WORKFLOWS.includes(run?.name))
  return {ok:false,reason:'Not an eligible completed catalog workflow'};
 if(typeof token!=='string'||token.length<10)
  throw Error('GitHub Actions token missing');
 const call=async(path,method='GET',payload=null)=>{
  const response=await fetcher(apiBase+path,{
   method,headers:{Authorization:'Bearer '+token,
    'Accept':'application/vnd.github+json',
    'X-GitHub-Api-Version':'2022-11-28',
    ...(payload?{'Content-Type':'application/json'}:{})},
   ...(payload?{body:JSON.stringify(payload)}:{}),
   signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('GitHub '+method+' '+path.split('?')[0]+' HTTP '+response.status);
  return response.json();
 };
 const branch=run.head_branch;
 const pulls=await call('/repos/'+REPO+'/pulls?'+qs({state:'open',head:'bonaqu:'+branch,per_page:20}));
 if(!Array.isArray(pulls)||pulls.length!==1)
  return {ok:false,reason:'Expected exactly one open catalog PR'};
 const pr=await call('/repos/'+REPO+'/pulls/'+pulls[0].number);
 if(!Number.isSafeInteger(pr?.changed_files)||pr.changed_files<1||
    pr.changed_files>ALLOWED_FILES.length)
  return {ok:false,reason:'Pull request has an unexpected number of files'};
 const files=await call('/repos/'+REPO+'/pulls/'+pr.number+'/files?per_page=100');
 const workflowRuns=await call('/repos/'+REPO+'/actions/runs?'+qs({
  event:'pull_request',head_sha:pr.head.sha,per_page:100}));
 const assessed=assessCatalogPullRequest({event,pr,files,
  runs:workflowRuns?.workflow_runs});
 if(!assessed.ok)return assessed;
 const liveParity=await catalogVerifier({pr,snapshot:assessed.snapshot,fetcher});
 if(!liveParity?.ok)return {ok:false,
  reason:liveParity?.reason||'Active D1 and GitHub catalog parity not confirmed'};
 // Conditional GitHub merge uses the expected exact head SHA. Concurrent PR
 // edits cannot silently publish a different catalog.
 const result=await call('/repos/'+REPO+'/pulls/'+pr.number+'/merge','PUT',{
  sha:assessed.headSha,merge_method:'squash',
  commit_title:'catalog: auto-publish verified fallback '+assessed.snapshot});
 if(result?.merged!==true)throw Error('GitHub did not confirm the fallback PR merge');
 return {ok:true,prNumber:pr.number,snapshot:assessed.snapshot,
  headSha:assessed.headSha,branch,mergeSha:result.sha};
}
// Actions-created merges may not emit a new push event. The catalog fallback
// is not fully published until Pages is rebuilt and the independent live
// D1/Pages verifier is dispatched. This helper NEVER edits D1.
// Validate the exact confirmed merge before asking GitHub to publish anything.
export async function scheduleCatalogPostMergeVerification({
 result,token,fetcher=fetch,apiBase='https://api.github.com'
}={}){
 if(result?.ok!==true||!Number.isSafeInteger(result.prNumber)||
  result.prNumber<1||!/^[a-f0-9]{40}$/.test(String(result.mergeSha||''))||
  !/^ps-[a-z0-9-]{8,64}$/.test(String(result.snapshot||''))||
  result.branch!=='catalog/snapshot-'+result.snapshot||
  typeof token!=='string'||token.length<10||typeof fetcher!=='function')
  throw Error('Refusing to schedule an unverified catalog merge');
 const root='/repos/'+REPO;
 const request=async (path,method='GET',body=null)=>{
  const response=await fetcher(apiBase+root+path,{
   method,redirect:'error',
   headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
    'X-GitHub-Api-Version':'2022-11-28',
    ...(body?{'Content-Type':'application/json'}:{})},
   ...(body?{body:JSON.stringify(body)}:{}),
   signal:AbortSignal.timeout(20000)
  });
  if(!response?.ok)
   throw Error('GitHub '+method+' '+path+' HTTP '+String(response?.status??'unknown'));
  return response.status===204?null:response.json();
 };
 const current=await request('/git/ref/heads/'+BASE);
 if(current?.object?.sha!==result.mergeSha)
  throw Error('Catalog merge is no longer the current protected head; a newer release must own publication');
 // Both operations are needed. Do not mask a failed Pages build request with
 // a successful workflow dispatch or vice versa.
 const errors=[],requested=[];
 for(const item of [
  {name:'Pages rebuild',path:'/pages/builds',body:{}},
  {name:'read-only acceptance',path:'/actions/workflows/live-readonly.yml/dispatches',
   body:{ref:BASE}}
 ]){
  try{
   await request(item.path,'POST',item.body);
   requested.push(item.name);
  }catch(error){errors.push(item.name+': '+String(error.message||error));}
 }
 if(errors.length)throw Error('Catalog merged but follow-up publication incomplete: '+errors.join('; '));
 return {ok:true,mergeSha:result.mergeSha,requested};
}
if(process.argv[1]?.endsWith('/catalog-fallback-auto-merge.mjs')){
 const file=process.env.GITHUB_EVENT_PATH,token=process.env.GITHUB_TOKEN;
 try{
  const event=JSON.parse(readFileSync(file,'utf8'));
  const result=await autoMergeFromEvent({event,token});
  console.log(JSON.stringify(result));
  if(result.ok){
   // Request the Pages rebuild and separate read-only acceptance BEFORE
   // retiring the verified PR branch. A GITHUB_TOKEN merge does not reliably
   // trigger the protected main push workflows. Always attempt SHA-safe
   // cleanup even if scheduling fails after the merge.
   let followUpError=null;
   try{
    const followUp=await scheduleCatalogPostMergeVerification({result,token});
    console.log('Catalog post-merge publication scheduled:',JSON.stringify(followUp));
   }catch(error){
    followUpError=error;
    console.error('Catalog merged, but post-merge publication needs attention:',error.message);
   }
   const retired=await prune({token,repo:REPO,ref:'refs/heads/'+BASE,
    reviewed:{[result.branch]:result.headSha},
    archiveDate:new Date().toISOString().slice(0,10)});
   console.log(JSON.stringify({retired}));
   if(retired.failed.length||retired.moved.length||retired.skipped.length||
    retired.deleted.length+retired.gone.length!==1)
    throw Error('Verified catalog fallback merged but its branch was not safely retired');
   if(followUpError)throw followUpError;
  }
 }catch(error){console.error('Catalog fallback automation: '+error.message);process.exitCode=1}
}
