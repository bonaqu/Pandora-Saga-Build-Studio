// The only operation the owner can dispatch is the protected original-artwork
// workflow. Neither the branch, source URL, file list nor executable is input.
import {githubCatalogEnabled} from './pandora-studio-github-catalog-pr.js';
const repo='bonaqu/Pandora-Saga-Build-Studio',branch='bonaqu_projects';
const github='https://api.github.com/repos/'+repo;
const workflow='catalog-icon-reconcile.yml',event='studio-original-icons';
const ticket=/^[a-f0-9]{32}$/;
const title='Studio icons ';
const positive=n=>Number.isSafeInteger(n)&&n>0;
const requestOptions=()=>({redirect:'error',signal:AbortSignal.timeout(12000)});
const denied=status=>Object.assign(Error('Icon refresh unavailable'),{status});
async function api(env,path,body){
 const headers={'User-Agent':'Pandora-Studio-Icons',Accept:'application/vnd.github+json',
  'X-GitHub-Api-Version':'2022-11-28',Authorization:'Bearer '+env.GITHUB_CATALOG_TOKEN};
 if(body)headers['Content-Type']='application/json';
 const call=()=>fetch(github+path,{...requestOptions(),headers,
  ...(body?{method:'POST',body:JSON.stringify(body)}:{method:'GET'})});
 let r=await call();
 // A contents-only credential may not have Actions read permission.
 // Public run metadata is also available without authentication.
 if(!body&&[403,404].includes(r.status)){
  delete headers.Authorization;r=await call();
 }
 if(body){
  if(r.status!==204)throw denied([401,403,404,422].includes(r.status)?503:502);
  return;
 }
 if(!r.ok)throw denied(503);
 return r.json();
}
async function counts(){
 const r=await fetch('https://bonaqu.github.io/Pandora-Saga-Build-Studio/assets/os-icon-manifest.json',
  {...requestOptions(),cache:'no-store'});
 if(!r.ok)return {};
 const data=await r.json(),{expected,present,missing}=data?.count||{};
 if(![expected,present,missing].every(n=>Number.isSafeInteger(n)&&n>=0)||
    present+missing!==expected)return {};
 const totals={expected,present,missing};
 if(Array.isArray(data.missing)&&data.missing.length===missing){
  const groups={items:0,skills:0,souls:0};
  let aliases=0;
  for(const row of data.missing){
   if(!Object.hasOwn(groups,row?.kind))return totals;
   groups[row.kind]++;
   if(row.kind==='skills'&&data.icons?.skills?.[data.displayAliases?.skills?.[row.stem]])aliases++;
  }
  totals.groups=groups;
  totals.aliases=aliases;
 }
 return totals;
}
async function recent(env){
 const data=await api(env,'/actions/workflows/'+workflow+'/runs?branch='+branch+'&per_page=30');
 if(!Array.isArray(data?.workflow_runs))throw denied(503);
 return data.workflow_runs.filter(row=>positive(row?.id)&&row.head_branch===branch&&
  row.path==='.github/workflows/'+workflow&&row.repository?.full_name===repo);
}
const isOwnerRun=r=>r.event==='repository_dispatch'&&
 typeof r.display_title==='string'&&r.display_title.startsWith(title)&&
 ticket.test(r.display_title.slice(title.length));
const pending=row=>row.status!=='completed';
function resultFor(row){
 if(pending(row))return row.status==='in_progress'?'in_progress':'queued';
 return ['success','cancelled'].includes(row.conclusion)?row.conclusion:'failure';
}
async function summary(env,row){
 const data=await api(env,'/actions/runs/'+row.id+'/jobs?per_page=10');
 const step=data?.jobs?.find(job=>job.name==='mirror'&&job.conclusion==='success')
  ?.steps?.find(s=>s.conclusion==='success'&&s.name?.startsWith('Icon result '));
 const found=/^Icon result (\d{1,6}) (\d{1,6}) (\d{1,6}) (\d{1,6})$/.exec(step?.name);
 if(!found)return {};
 const [checked,added,updated,failed]=found.slice(1).map(Number);
 return added+updated+failed<=checked?{checked,added,updated,failed}:{};
}
export async function iconStatus(env,requestId){
 if(requestId!==null&&!ticket.test(requestId))throw denied(400);
 const totals=counts().catch(()=>({}));
 const unavailable={enabled:false,status:'unavailable'};
 if(!githubCatalogEnabled(env))return {...unavailable,...await totals};
 try{
  const runs=await recent(env);
  const run=requestId?runs.find(r=>isOwnerRun(r)&&r.display_title===title+requestId):
   runs.find(pending)||runs[0];
  const common={enabled:true,...await totals};
  if(!run)return {...common,status:requestId?'queued':'idle'};
  const status=resultFor(run);
  const result={...common,runId:run.id,status};
  if(!isOwnerRun(run))result.background=true;
  if(!pending(run))result.finishedAt=run.updated_at;
  if(status==='success'&&isOwnerRun(run)){
   const report=await summary(env,run).catch(()=>({}));
   // An action can conclude without the scan (e.g. skipped jobs). Do not
   // turn an unavailable result into "nothing changed".
   if(!report.checked)return {...result,status:'unavailable'};
   Object.assign(result,report);
  }
  return result;
 }catch{return {...unavailable,...await totals}}
}
// Collapse rapid double clicks in this isolate. The shared Actions concurrency
// group and the original-asset PR's exact base check protect other isolates.
let submitting=false,lastAccepted=0;
export async function requestIconRefresh(env,data){
 if(!data||data.mode!=='refresh'||Object.keys(data).length!==1)throw denied(400);
 if(!githubCatalogEnabled(env))throw denied(503);
 if(submitting||Date.now()-lastAccepted<15000)throw denied(409);
 submitting=true;
 try{
  if((await recent(env)).some(pending))throw denied(409);
  const requestId=crypto.randomUUID().replaceAll('-','');
  await api(env,'/dispatches',{event_type:event,client_payload:{request_id:requestId}});
  lastAccepted=Date.now();
  return {queued:true,requestId};
 }finally{submitting=false}
}
