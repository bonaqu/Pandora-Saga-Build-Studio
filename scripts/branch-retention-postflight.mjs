// Postflight for the owner's one-permanent-branch policy.
// An OPEN protected PR has a legitimate temporary head. A detached branch
// without an open PR is not permitted, even when it came from an old Action.
const REPO='bonaqu/Pandora-Saga-Build-Studio',BASE='bonaqu_projects';
export function assessBranchRetention(branches,pulls){
 if(!Array.isArray(branches)||!Array.isArray(pulls)||
  branches.some(name=>typeof name!=='string'||!name)||
  new Set(branches).size!==branches.length)
  return {ok:false,reason:'Incomplete or invalid branch/PR listing',unexpected:[]};
 if(!branches.includes(BASE))
  return {ok:false,reason:'Protected production branch missing',unexpected:branches};
 const active=new Set(pulls.filter(p=>p?.state==='open'&&
  p.head?.repo?.full_name===REPO&&p.base?.repo?.full_name===REPO&&
  p.base?.ref===BASE&&typeof p.head?.ref==='string')
  .map(p=>p.head.ref));
 const unexpected=branches.filter(name=>name!==BASE&&!active.has(name));
 return {ok:unexpected.length===0,
  reason:unexpected.length?'Unaudited orphan branch':'Only production and active PR heads',
  unexpected,activePrBranches:[...active].filter(name=>branches.includes(name))};
}
async function run(){
 if(process.env.GITHUB_REPOSITORY!==REPO||
  process.env.GITHUB_REF!=='refs/heads/'+BASE)
  throw Error('Postflight must run from the protected production branch');
 const token=process.env.GH_TOKEN;
 if(!token)throw Error('GH_TOKEN is required for complete branch/PR audit');
 const api='https://api.github.com/repos/'+REPO;
 const headers={Authorization:'Bearer '+token,
  Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 async function list(path){
  const all=[];
  for(let page=1;page<=20;page++){
   const response=await fetch(api+path+(path.includes('?')?'&':'?')+
    'per_page=100&page='+page,{headers,signal:AbortSignal.timeout(20000)});
   if(!response.ok)throw Error('Cannot audit '+path+': HTTP '+response.status);
   const chunk=await response.json();
   if(!Array.isArray(chunk)||chunk.length>100)throw Error('Malformed listing '+path);
   all.push(...chunk);
   if(chunk.length<100)return all;
  }
  throw Error('Listing incomplete after 20 pages: '+path);
 }
 const [heads,prs]=await Promise.all([list('/branches'),list('/pulls?state=open')]);
 const result=assessBranchRetention(heads.map(x=>x.name),prs);
 console.log(JSON.stringify({branches:heads.map(x=>x.name),...result}));
 if(!result.ok)throw Error('Unexpected non-production branch: '+
  result.unexpected.join(', ')+' ('+result.reason+')');
}
if(process.argv[1]?.endsWith('/branch-retention-postflight.mjs'))
 run().catch(error=>{console.error(error);process.exitCode=1});
