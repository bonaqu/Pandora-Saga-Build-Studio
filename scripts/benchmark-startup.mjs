// Optional isolated browser A/B experiment for the *same* source revision.
// Measures rendered editor readiness, not proof of speed for every network.
// No production requests, account access, catalog mutation, or D1 writes.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const ROOT=resolve(fileURLToPath(new URL('../',import.meta.url)));
const BASE='http://127.0.0.1:4173/';
const original=readFileSync(resolve(ROOT,'index.html'),'utf8');
const pattern=/<script defer src="([^"]+\.js\?v=[0-9.]+)"><\/script>/g;
let classicCount=0;
const blocking=original.replace(pattern,(tag,src)=>{
 if(src.startsWith('pandora-studio-update-manager.js?'))return tag;
 classicCount++;
 return '<script src="'+src+'"></script>';
});
assert.ok(classicCount>=10,'Expected ordered classic scripts eligible for comparison');
assert.notEqual(blocking,original,'Cannot compare identical loading schedules');
assert.ok(original.includes('Bootstrap asset watchdog'));
assert.ok(original.includes('<script type="module" src="pandora-studio-app.js'));
const variants=Object.freeze({blocking,deferred:original});
const pause=ms=>new Promise(resolvePause=>setTimeout(resolvePause,ms));
const median=values=>{
 const sorted=[...values].sort((a,b)=>a-b);
 return (sorted[(sorted.length-1)>>1]+sorted[sorted.length>>1])/2;
};

async function runOne(browser,{variant,latencyMs,sequence}){
 const context=await browser.newContext({viewport:{width:1366,height:850}});
 const errors=[],failed=[];
 await context.route('**/*',async route=>{
  const request=route.request(),url=request.url();
  if(url===BASE){
   return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:variants[variant]});
  }
  // The benchmark never contacts Cloudflare, user accounts or any remote URL.
  if(!url.startsWith(BASE))return route.abort();
  if(latencyMs>0&&request.resourceType()==='script')await pause(latencyMs);
  return route.continue();
 });
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 page.on('requestfailed',request=>{
  if(request.url().startsWith(BASE))failed.push(request.url());
 });
 const start=performance.now();
 try{
  await page.goto(BASE,{waitUntil:'domcontentloaded',timeout:85000});
  await page.waitForFunction(()=>
   document.querySelector('#raceGrid')?.children.length>0&&
   Boolean(document.querySelector('#hero')?.getAttribute('src')),null,
   {timeout:85000});
  const readyMs=Math.round(performance.now()-start);
  const state=await page.evaluate(()=>{
   const nav=performance.getEntriesByType('navigation')[0];
   return{
    domContentLoadedMs:Math.round(nav?.domContentLoadedEventEnd||0),
    classicScripts:document.querySelectorAll('script[src]:not([type="module"])').length,
    raceCount:document.querySelector('#raceGrid')?.children.length||0,
    level:document.querySelector('#levelOut')?.textContent?.trim()||'',
    onlineGateAvailable:Boolean(window.PandoraStudioOnlineGate),
    watchdogAvailable:Boolean(window.__psPrebootInert)
   };
  });
  assert.deepEqual(errors,[],'Browser exception for '+variant);
  assert.deepEqual(failed,[],'Failed same-origin resource for '+variant);
  assert.equal(state.level,'1','Default character level changed');
  assert.ok(state.raceCount>0,'Game UI did not initialize');
  assert.equal(state.onlineGateAvailable,true,'Required online D1 gate failed to initialize');
  return {variant,latencyMs,sequence,readyMs,...state};
 }finally{
  await context.close();
 }
}

let browser;
try{
 // Static localhost fixture server must already be running. Never start the
 // production server or bypass the browser's real online-only guards.
 const probe=await fetch(BASE,{signal:AbortSignal.timeout(10000)});
 assert.ok(probe.ok,'Local fixture server unavailable');
 browser=await chromium.launch({headless:true});
 const records=[],warmups=[];
 const conditions=[0,50]; // real local scheduling and simulated 50ms JS latency
 // Startup cold-cache/JIT variability dominated the original two samples.
 // Warm up both variants first; exclude warmups from recorded medians.
 const sequence=[
  'blocking','deferred','deferred','blocking',
  'blocking','deferred','deferred','blocking',
  'blocking','deferred','deferred','blocking'
 ];
 for(const latencyMs of conditions){
  for(const [index,variant] of ['blocking','deferred'].entries()){
   const row=await runOne(browser,{variant,latencyMs,sequence:-2+index});
   warmups.push(row);
   console.log('STARTUP_WARMUP '+JSON.stringify(row));
  }
  for(const [index,variant] of sequence.entries()){
   const row=await runOne(browser,{variant,latencyMs,sequence:index});
   records.push(row);
   console.log('STARTUP_SAMPLE '+JSON.stringify(row));
  }
 }
 const summary=conditions.map(latencyMs=>{
  const current=records.filter(row=>row.latencyMs===latencyMs);
  const blockingSamples=current.filter(row=>row.variant==='blocking').map(row=>row.readyMs);
  const deferredSamples=current.filter(row=>row.variant==='deferred').map(row=>row.readyMs);
  assert.equal(blockingSamples.length,6);
  assert.equal(deferredSamples.length,6);
  const noDefer=median(blockingSamples),defer=median(deferredSamples);
  return {scriptLatencyMs:latencyMs,blockingMedianMs:noDefer,
   deferredMedianMs:defer,deltaMs:Math.round(defer-noDefer),
   relativeChangePercent:Math.round(100*(defer-noDefer)/noDefer),
   blockingRangeMs:[Math.min(...blockingSamples),Math.max(...blockingSamples)],
   deferredRangeMs:[Math.min(...deferredSamples),Math.max(...deferredSamples)]};
 });
 const report={release:JSON.parse(readFileSync(resolve(ROOT,'site-version.json'),'utf8')).release,
  mode:'local-fixture-AB',sameGameData:true,classicCount,
  samplesPerVariantPerCondition:6,excludedWarmupsPerVariant:1,summary,records,warmups};
 const out=resolve(ROOT,'artifacts/perf/startup-ab.json');
 mkdirSync(resolve(ROOT,'artifacts/perf'),{recursive:true});
 writeFileSync(out,JSON.stringify(report,null,2)+'\n');
 console.log('STARTUP_COMPARISON '+JSON.stringify(report.summary));
 console.log('Benchmark is observational; local server and simulated latency do not predict production/user timing.');
}catch(error){
 console.error('STARTUP_BENCHMARK_FAILED',String(error.stack||error));
 process.exitCode=1;
}finally{
 await browser?.close();
}