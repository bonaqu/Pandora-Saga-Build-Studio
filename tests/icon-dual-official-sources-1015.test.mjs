import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fetchVerifiedOriginalIcon,MAX_ORIGINAL_ICON_BYTES} from
 '../scripts/fetch-verified-original-icon.mjs';
import {originalIconUrls} from '../scripts/icon-utils.mjs';
const webp=()=>{
 const bytes=new Uint8Array(24);
 bytes.set([82,73,70,70,16,0,0,0,87,69,66,80,86,80,56,32],0);
 bytes.set([1,2,3,4],20);
 return bytes;
};
const response=(status,bytes=webp(),length=null)=>({
 status,ok:status===200,headers:{get:key=>
  key==='content-length'?length:null},
 arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,
  bytes.byteOffset+bytes.byteLength)
});
const options={wait:async()=>{},retries:2};
test('first verified canonical host wins without querying alternate or inventing a URL',async()=>{
 const urls=[];const bytes=webp();
 const res=await fetchVerifiedOriginalIcon('items','I_000001_00',{
  ...options,fetchImpl:async(url,req)=>{
   urls.push(url);assert.equal(req.redirect,'error');
   assert.equal(req.method,'GET');return response(200,bytes);
  }});
 assert.deepEqual(urls,originalIconUrls('items','I_000001_00').slice(0,1));
 assert.equal(res.url,urls[0]);assert.deepEqual(res.bytes,bytes);
 assert.equal(res.error,null);
});
test('second verified host recovers authentic WebP if primary original is absent',async()=>{
 const urls=[];
 const res=await fetchVerifiedOriginalIcon('items','I_011307_00',{
  ...options,fetchImpl:async url=>{
   urls.push(url);
   return response(urls.length===1?404:200);
  }});
 assert.deepEqual(urls,originalIconUrls('items','I_011307_00'));
 assert.equal(res.url,urls[1]);
 assert.equal(res.error,null);
 assert.equal(res.attempts[0].status,'HTTP 404');
 assert.equal(res.attempts[1].status,'found');
});
test('only confirmed 404 on BOTH official origins is safe to mark missing',async()=>{
 const calls=[];const result=await fetchVerifiedOriginalIcon('skills','skill_100000501',{
  ...options,fetchImpl:async url=>{calls.push(url);return response(404)}});
 assert.equal(result.error,'HTTP 404');
 assert.deepEqual(calls,originalIconUrls('skills','skill_100000501'));
 assert.equal(result.bytes,null);
});
test('transient error on either origin is not disguised as an original 404',async()=>{
 let calls=0;
 const r=await fetchVerifiedOriginalIcon('souls','I_103000_00',{
  ...options,fetchImpl:async(url)=>{
   calls++;return response(url.includes('www.')?404:503);
  }});
 assert.equal(calls,4,'retry 503 three times but each 404 only once');
 assert.match(r.error,/HTTP 503/);
 assert.notEqual(r.error,'HTTP 404');
});
test('200 HTML SPA fallback is rejected as a nonimage, never a recovered icon',async()=>{
 const bytes=new Uint8Array(64);const r=await fetchVerifiedOriginalIcon('items','I_011307_00',{
  ...options,fetchImpl:async()=>response(200,bytes)});
 assert.equal(r.bytes,null);
 assert.match(r.error,/not a verified RIFF\/WebP image/);
});
test('oversize responses, redirects and invalid category/stems fail closed',async()=>{
 const r=await fetchVerifiedOriginalIcon('items','I_011307_00',{
  ...options,fetchImpl:async()=>response(200,webp(),String(MAX_ORIGINAL_ICON_BYTES+1))});
 assert.equal(r.bytes,null);assert.match(r.error,/size limit/);
 const redirected=await fetchVerifiedOriginalIcon('items','I_011307_00',{
  ...options,fetchImpl:async()=>{throw Error('redirect mode is set to error')}});
 assert.equal(redirected.bytes,null);
 assert.notEqual(redirected.error,'HTTP 404');
 for(const [kind,stem] of [['../items','safe'],['items','../escape']])
  await assert.rejects(fetchVerifiedOriginalIcon(kind,stem,{
   ...options,fetchImpl:async()=>response(200)}),/Unknown icon category|Unsafe icon filename/);
});
test('source inventory and workflow use only two exact verified OS icon hosts',()=>{
 const mirror=readFileSync(new URL('../scripts/mirror-os-icons.mjs',import.meta.url),'utf8');
 const rep=readFileSync(new URL('../scripts/report-missing-original-artwork.mjs',import.meta.url),'utf8');
 const workflow=readFileSync(new URL('../.github/workflows/catalog-icon-reconcile.yml',import.meta.url),'utf8');
 assert.match(mirror,/fetchVerifiedOriginalIcon\\(row.kind,row.stem\\)/);
 assert.match(rep,/verifiedSourceCandidates:originalIconUrls\\(row.kind,row.stem\\)/);
 assert.match(workflow,/node scripts\\/mirror-os-icons\\.mjs --retry-404/);
 assert.doesNotMatch(workflow,/schedule:|cron:|wrangler d1/);
});
