// Verify what players actually receive from GitHub Pages. A successful D1
// readback or an unchanged site-version.json cannot prove that catalog-only
// JSON reached Pages after an Actions-token PR squash merge.
// Read-only GETs, exact 17 reviewed source files, no auth, no D1 writes.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {SOURCE_NAMES} from './catalog-fallback-auto-merge.mjs';

export const PAGES_CATALOG_ROOT='https://bonaqu.github.io/Pandora-Saga-Build-Studio/data/os/';
const canonical=v=>Array.isArray(v)?v.map(canonical):
 v&&typeof v==='object'?Object.fromEntries(
  Object.keys(v).sort().map(key=>[key,canonical(v[key])])):v;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const loadCurrent=name=>JSON.parse(readFileSync(
 new URL('../data/os/'+name+'.json',import.meta.url),'utf8'));

export async function verifyPublishedPagesCatalog({
 names=SOURCE_NAMES,loadLocal=loadCurrent,fetcher=fetch,
 attempts=24,intervalMs=5000,delay=ms=>new Promise(r=>setTimeout(r,ms)),
 onProgress=message=>console.log(message),clock=Date.now
}={}){
 if(!Array.isArray(names)||!names.length||new Set(names).size!==names.length||
  names.some(n=>!SOURCE_NAMES.includes(n))||
  typeof loadLocal!=='function'||typeof fetcher!=='function'||
  typeof delay!=='function'||typeof onProgress!=='function'||
  typeof clock!=='function'||!Number.isSafeInteger(attempts)||
  attempts<1||attempts>60||!Number.isSafeInteger(intervalMs)||
  intervalMs<0||intervalMs>60000)throw Error('Invalid public catalog acceptance settings');
 const expected=new Map(names.map(name=>[name,loadLocal(name)]));
 // Do NOT carry success forward across attempts. A Pages deployment may swap
 // JSON files between polls: an old 'meta' success combined with a newer
 // 'items' success does not prove a coherent published catalog.
 // Every successful acceptance must cover all 17 URLs in ONE complete pass.
 let lastMissing=[...names];
 for(let attempt=1;attempt<=attempts;attempt++){
  const remaining=new Set(names);
  const pending=names;
  for(let offset=0;offset<pending.length;offset+=4){
   const rows=await Promise.all(pending.slice(offset,offset+4).map(async name=>{
    try{
     const response=await fetcher(PAGES_CATALOG_ROOT+
      name+'.json?verified='+clock(),{
       method:'GET',cache:'no-store',redirect:'error',
       signal:AbortSignal.timeout(10000)
      });
     if(response?.status!==200||response.ok!==true)
      return {name,ok:false};
     const value=await response.json();
     return {name,ok:equal(expected.get(name),value)};
    }catch{return {name,ok:false};}
   }));
   for(const row of rows)if(row.ok)remaining.delete(row.name);
  }
  if(!remaining.size){
   onProgress('Public Pages catalog matched '+names.length+
    '/'+names.length+' checked-in JSON files on attempt '+attempt);
   return {ok:true,verified:names.length,attempts:attempt};
  }
  lastMissing=[...remaining];
  onProgress('Awaiting public Pages JSON: '+(names.length-remaining.size)+
   '/'+names.length+' verified, remaining: '+[...remaining].join(', ')+
   ', attempt '+attempt+'/'+attempts);
  if(attempt<attempts)await delay(intervalMs);
 }
 throw Error('Public Pages catalog did not reach protected source: '+
  lastMissing.join(', '));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 try{await verifyPublishedPagesCatalog()}
 catch(error){console.error(error.message);process.exitCode=1}
