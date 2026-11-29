#!/usr/bin/env node
// Trusted protected-main permission smoke. Never creates a real PR:
// the intentionally non-existent head must be rejected with HTTP 422.
// A repository-level Actions PR restriction used to reject this POST as 403.
const REPO='bonaqu/Pandora-Saga-Build-Studio',BASE='bonaqu_projects';
export function evaluateActionsPRPermission(status,payload){
 if(status===422&&typeof payload?.message==='string'&&
  /validation failed/i.test(payload.message))
  return {ok:true,reason:'Nonexistent head rejected by PR validation as expected'};
 if(status===403)return {ok:false,reason:
  'GitHub Actions may not create PRs (HTTP 403): check repository and organization Actions workflow permissions'};
 if(status===401)return {ok:false,reason:'GitHub Actions token was not accepted (HTTP 401)'};
 return {ok:false,reason:'Unexpected PR permission probe status: HTTP '+status};
}
export function nonexistentProbeHead(runId,attempt){
 if(!/^[1-9][0-9]{4,19}$/.test(String(runId??''))||
  !/^[1-9][0-9]{0,3}$/.test(String(attempt??'')))
  throw Error('A trusted workflow run ID and attempt are required');
 return 'catalog/permission-probe-nonexistent-'+runId+'-'+attempt;
}
async function run(){
 if(process.env.GITHUB_ACTIONS!=='true'||
  process.env.GITHUB_REPOSITORY!==REPO||
  process.env.GITHUB_REF!=='refs/heads/'+BASE)
  throw Error('Only trusted production GitHub Actions may check PR creation permission');
 const token=process.env.GITHUB_TOKEN;
 if(typeof token!=='string'||token.length<10)throw Error('Actions token is unavailable');
 const head=nonexistentProbeHead(process.env.GITHUB_RUN_ID,process.env.GITHUB_RUN_ATTEMPT);
 const response=await fetch('https://api.github.com/repos/'+REPO+'/pulls',{
  method:'POST',
  headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
   'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},
  body:JSON.stringify({base:BASE,head,
   title:'Permission validation: nonexistent branch (must never create PR)'}),
  signal:AbortSignal.timeout(20000)
 });
 let payload=null;
 try{payload=await response.json()}catch{}
 const result=evaluateActionsPRPermission(response.status,payload);
 if(!result.ok)throw Error(result.reason);
 console.log('Actions PR creation permission OK: '+result.reason+'; no PR was created');
}
if(process.argv[1]?.endsWith('/probe-actions-pr-creation.mjs'))
 run().catch(error=>{console.error(error.message);process.exitCode=1});
