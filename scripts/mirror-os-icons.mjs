#!/usr/bin/env node
// Offline-first import of original Pandora Saga OS icons. Never manufacture
// lookalike textures, silently reclassify a 404, or overwrite a valid WebP on a failed lookup.
import {createHash} from 'node:crypto';
import {artworkVersion} from './os-artwork-version.mjs';
import {appendFile,readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {safeIconStem,isWebP} from './icon-utils.mjs';
import {catalogIconRows} from './icon-catalog-identities.mjs';
import {buildSkillDisplayAliases} from './skill-icon-display-aliases.mjs';
import {prioritizeIconRetries} from './icon-retry-queue.mjs';
import {fetchVerifiedOriginalIcon} from './fetch-verified-original-icon.mjs';
const root=join(dirname(fileURLToPath(import.meta.url)),'..');
const dry=process.argv.includes('--dry-run');
const refresh=process.argv.includes('--refresh');
const retry404=refresh||process.argv.includes('--retry-404');
const concurrency=8;
const limitArg=process.argv.find(x=>x.startsWith('--limit='));
const limit=limitArg?Number(limitArg.slice(8)):Infinity;
if(limitArg&&(!Number.isInteger(limit)||limit<1))throw Error('--limit must be a positive integer');
const readCatalog=async name=>JSON.parse(await readFile(join(root,'data/os',name+'.json'),'utf8'));
const [skills,items,souls]=await Promise.all(['skills','items','souls'].map(readCatalog));
const unique=catalogIconRows({skills,items,souls});
const key=row=>row.kind+'/'+row.stem;
const fileOf=row=>'assets/'+row.kind+'/icons/'+row.stem+'.webp';
const manifestPath=join(root,'assets','os-icon-manifest.json');
let prior=null;
try{prior=JSON.parse(await readFile(manifestPath,'utf8'))}
catch(error){if(error.code!=='ENOENT')throw error}
const known404=new Set((Array.isArray(prior?.missing)?prior.missing:[])
 .filter(row=>row?.error==='HTTP 404'&&['skills','items','souls'].includes(row.kind)&&
  /^[A-Za-z0-9_-]{1,120}$/.test(row.stem))
 .map(key));
// Recheck high-impact original URLs first in bounded --retry-404 batches.
// This never substitutes other images or changes the canonical manifest order.
const skillByStem=new Map(Object.values(skills).filter(x=>x.iconId).map(
 x=>['skill_'+safeIconStem(x.iconId),x]));
const retryPriority=row=>{
 if(row.kind==='items'||row.kind==='souls')return 0;
 const skill=skillByStem.get(row.stem);
 const hasClasses=Object.values(skill?.classes||{}).some(v=>v===1||v===true);
 if(hasClasses&&Array.isArray(skill.reqs)&&skill.reqs.length>0)return 1;
 if(hasClasses)return 2;
 if(skill?.learnable===true)return 3;
 return 4;
};
const existing=new Map(),available=new Map(),pending=[],failures=new Map();
let skippedKnown404=0;
for(const row of unique){
 const path=fileOf(row);
 try{
  const bytes=await readFile(join(root,path));
  if(isWebP(bytes)){
   available.set(key(row),path);
   if(!refresh)continue;
   existing.set(key(row),bytes);
  }
 }catch(error){if(error.code!=='ENOENT')throw error}
 if(known404.has(key(row))&&!retry404){skippedKnown404++;continue}
 pending.push(row);
}
// Newly imported icons take priority over known historical 404s.
// Current source icons are always ahead of historical HTTP 404s; rotate
// the older retry queue between verified catalog releases, without an
// ever-changing manifest timestamp or an unbounded CDN request burst.
const actionsRun=String(process.env.GITHUB_RUN_ID||'');
const retrySeed=/^[0-9]{1,20}$/.test(actionsRun)?
 Number(BigInt(actionsRun)%1000000000n):0;
if(retry404){
 const queue=prioritizeIconRetries(pending,known404,retryPriority,retrySeed);
 pending.splice(0,pending.length,...queue);
}
if(Number.isFinite(limit))pending.splice(limit);
let version=null;
if(!dry&&pending.length){
 try{version=await artworkVersion()}catch{}
 if(!version)console.warn('Version not found, checking canonical icon URLs');
}
const revisions={...prior?.revisions};
let index=0,downloaded=0,updated=0;

// Reject empty containers, oversized canvases and broken chunk lengths before
// replacing an existing image. Protected PRs also decode every icon in Chromium.
function hasStaticImage(input){
 const bytes=Buffer.from(input.buffer,input.byteOffset,input.byteLength);
 if(bytes.readUInt32LE(4)!==bytes.length-8)return false;
 const valid=(w,h)=>w>0&&h>0&&w<=2048&&h<=2048;
 let image=false,offset=12;
 while(offset+8<=bytes.length){
  const type=bytes.toString('latin1',offset,offset+4),size=bytes.readUInt32LE(offset+4);
  const pos=offset+8;
  offset=pos+size+(size&1);
  if(offset>bytes.length)return false;
  if(type==='VP8X'){
   if(size!==10||bytes[pos]&2||!valid(bytes.readUIntLE(pos+4,3)+1,bytes.readUIntLE(pos+7,3)+1))return false;
  }else if(type==='VP8L'){
   if(image||size<=5||bytes[pos]!==47)return false;
   const bits=bytes.readUInt32LE(pos+1);
   if(bits>>>29||!valid((bits&16383)+1,((bits>>>14)&16383)+1))return false;
   image=true;
  }else if(type==='VP8 '){
   if(image||size<=10||bytes.readUIntLE(pos+3,3)!==0x2a019d||
      !valid(bytes.readUInt16LE(pos+6)&16383,bytes.readUInt16LE(pos+8)&16383))return false;
   image=true;
  }
 }
 return image&&offset===bytes.length;
}
async function download(row){
 try{
  const verified=version?await fetchVerifiedOriginalIcon(row.kind,row.stem,{version}):
   await fetchVerifiedOriginalIcon(row.kind,row.stem);
  if(!verified.bytes){
   failures.set(key(row),verified.error);
   return;
  }
  const previous=existing.get(key(row));
  if(previous?.equals(verified.bytes))return;
  // Do not replace good art with a truncated transfer or an unverified mirror
  // if the canonical source is down. A later refresh will retry it.
  if((previous&&verified.attempts.some(a=>a.status==='failed'))||
   !hasStaticImage(verified.bytes)){
   failures.set(key(row),'Incomplete verification');return;
  }
  const path=fileOf(row),destination=join(root,path);
  await mkdir(dirname(destination),{recursive:true});
  const temporary=destination+'.partial';
  await writeFile(temporary,verified.bytes);
  await rename(temporary,destination);
  available.set(key(row),path);
  if(previous){
   revisions[path]=createHash('sha256').update(verified.bytes).digest('hex').slice(0,16);
   updated++;
  }else downloaded++;
 }catch(error){
  failures.set(key(row),String(error?.message||error));
 }
}
async function worker(){
 while(index<pending.length){
  const current=index++;
  if(!dry)await download(pending[current]);
  if(!dry&&(current+1)%100===0)console.log(current+1,'/',pending.length,'processed');
 }
}
await Promise.all(Array.from({length:concurrency},worker));
// Reconstruct the complete manifest from disk after the batch. Every previous
// verified 404 survives partial --limit runs unless its original was recovered.
const manifest={createdAt:new Date().toISOString(),
 icons:{skills:{},items:{},souls:{}},missing:[]};
for(const row of unique){
 const id=key(row),path=fileOf(row);
 if(!available.has(id)){
  try{if(isWebP(await readFile(join(root,path))))available.set(id,path)}
  catch(error){if(error.code!=='ENOENT')throw error}
 }
 if(available.has(id))manifest.icons[row.kind][row.stem]=path;
 else manifest.missing.push({kind:row.kind,stem:row.stem,error:
  failures.get(id)==='HTTP 404'||known404.has(id)?
   'HTTP 404':'Not attempted'});
}
const livePaths=new Set(available.values());
for(const path of Object.keys(revisions))if(!livePaths.has(path))delete revisions[path];
if(Object.keys(revisions).length)manifest.revisions=revisions;
const confirmed404=manifest.missing.filter(row=>row.error==='HTTP 404').length;
const unverified=manifest.missing.filter(row=>row.error!=='HTTP 404').length;
manifest.count={expected:unique.length,present:available.size,
 missing:manifest.missing.length,known404:confirmed404,unverified,
 processed:dry?0:pending.length,planned:pending.length};
// Presentation aliases are kept separate from verified originals and
// automatically rebuilt when source icon coverage changes.
// Only a confirmed missing original may get a source-reviewed display alias.
// New unprobed identities remain clearly without original artwork.
manifest.displayAliases={skills:buildSkillDisplayAliases(skills,manifest.icons.skills,
 manifest.missing.filter(row=>row.error==='HTTP 404'))};
// A read-only audit/periodic release check must NOT create a meaningless
// timestamp-only diff and another automated PR if nothing actually changed.
const meaningful=m=>JSON.stringify({
 icons:m?.icons,revisions:m?.revisions,missing:m?.missing,displayAliases:m?.displayAliases,
 counts:['expected','present','missing','known404','unverified']
  .map(k=>m?.count?.[k])
});
const contentChanged=!prior||meaningful(prior)!==meaningful(manifest);
if(!dry&&contentChanged){
 await mkdir(join(root,'assets'),{recursive:true});
 await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
}
const failed=[...failures.values()].filter(x=>x!=='HTTP 404').length;
if(!dry&&refresh&&process.env.GITHUB_OUTPUT){
 await appendFile(process.env.GITHUB_OUTPUT,'counts='+[pending.length,downloaded,updated,failed].join(' ')+'\n');
}
console.log(JSON.stringify({dryRun:dry,refresh,version,retry404,skippedKnown404,downloaded,updated,failed,
 firstPlanned:pending.slice(0,12).map(key),...manifest.count}));
// Confirmed 404 remains evidence; only non-404 network failures abort
// a full unbounded recheck.
if((!refresh&&!Number.isFinite(limit)&&[...failures.values()].some(x=>x!=='HTTP 404'))||
   (refresh&&failed>0&&failed===pending.length))
 process.exitCode=1;
