// Fail-closed documentation-only PR detector. No gameplay, security, D1,
// deployment, HTML, CSS, JS, JSON, or test source changes may take this lane.
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const rootDocs=new Set(['README.md','ROADMAP.md','CHANGELOG.md','AGENTS.md']);
export function isDocumentationPath(path){
 return typeof path==='string' &&
  (rootDocs.has(path) || /^docs\/(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.md$/.test(path));
}
export function pureDocumentationPaths(paths){
 return Array.isArray(paths)&&paths.length>0&&paths.length<=64&&
  new Set(paths).size===paths.length&&paths.every(isDocumentationPath);
}
export function docsOnlyImpact({event,parents,changes}={}){
 return event==='pull_request'&&parents===2&&Array.isArray(changes)&&
  changes.every(item=>item&&typeof item.path==='string')&&
  pureDocumentationPaths(changes.map(item=>item.path))&&
  changes.every(item=>(item.status==='M'||item.status==='A')&&item.mode==='100644');
}
const git=args=>execFileSync('git',args,{encoding:'utf8',maxBuffer:4000000});

export function fromVerifiedDocsMerge(env=process.env){
 if(env.GITHUB_EVENT_NAME!=='pull_request')return false;
 const parents=git(['rev-list','--parents','-n','1','HEAD']).trim().split(/\s+/);
 if(parents.length!==3)return false; // exact synthetic merge [merge,base,PR]
 const output=git(['diff','--name-status','--no-renames','-z',parents[1],'HEAD']);
 const rows=output.split('\0').filter(Boolean);
 if(!rows.length||rows.length%2!==0)return false;
 const changes=[];
 for(let i=0;i<rows.length;i+=2){
  const [status,path]=[rows[i],rows[i+1]];
  if(!isDocumentationPath(path))return false;
  const entry=git(['ls-tree','HEAD','--',path]).trim();
  const match=entry.match(/^(100644|100755|120000|160000) blob [0-9a-f]{40,64}\t/);
  if(!match)return false;
  changes.push({status,path,mode:match[1]});
 }
 return docsOnlyImpact({event:env.GITHUB_EVENT_NAME,parents:2,changes});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(fromVerifiedDocsMerge()?'docs':'full')}
 catch(error){console.error('Documentation-only PR not proven: '+error.message);console.log('full')}
}
