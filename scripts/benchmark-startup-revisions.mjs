#!/usr/bin/env node
// Reproducible, read-only A/B measurement; deliberately not a timing CI gate.
// App sources are served unchanged. A public .test hostname exercises the D1
// gate; only its API reads receive a shared, immutable local fixture snapshot.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,readdir,realpath,mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {arch,cpus,freemem,platform,release,totalmem} from 'node:os';
import {dirname,extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const help=`Usage: node scripts/benchmark-startup-revisions.mjs --baseline PATH [options]

  --candidate PATH         Candidate checkout (default: this script's checkout)
  --fixtures PATH          Shared catalog checkout (default: baseline)
  --trials N               Measured pairs, alternating A/B then B/A (default: 9)
  --warmups N              Unreported warmup pairs (default: 1)
  --baseline-port N        Loopback HTTP port (default: 4191)
  --candidate-port N       Loopback HTTP port (default: 4192)
  --api-delay-ms N          Constant delay per fixture GET, not RTT (default: 0)
  --revisit 0|1            Also measure a fresh context with the first visit's guest storage (default: 0)
  --cpu-throttle N          Chromium CPU slowdown factor (default: 1)
  --timeout-ms N            Functional readiness timeout (default: 45000)
  --executable-path PATH    Optional compatible Chromium executable
  --output PATH            Save complete JSON report; otherwise print to stdout
  --help                   Show this help

Run without competing CPU-heavy tasks. Each trial uses a new browser context
with empty storage, disabled HTTP cache and blocked service workers. Warmups
warm the browser process/OS filesystem; this is not a cold-device benchmark.
With --revisit 1, each first visit is followed by a new isolated context seeded
with its local storage/cookies. No sessionStorage or HTTP cache is transferred.
Only timing/resource/API metadata is reported, never the stored values.
All browser requests outside the two local origins are intercepted. The known
Worker API is answered from fixtures; all other external traffic is aborted.
No production requests or writes are sent. Local HTTP is uncompressed; source
bytes are not gzip/Brotli savings or production bandwidth. Timings are local
observations, not a promise of a production speedup. No timing threshold fails
the run; invalid startup, missing Book, JS exceptions or attempted writes do.
`;

function parseArgs(args){
 const defaults={candidate:fileURLToPath(new URL('../',import.meta.url)),
  trials:9,warmups:1,'baseline-port':4191,'candidate-port':4192,
  'api-delay-ms':0,revisit:0,'cpu-throttle':1,'timeout-ms':45000};
 const allowed=new Set([...Object.keys(defaults),'baseline','fixtures','executable-path','output']);
 const options={...defaults};
 for(let i=0;i<args.length;i++){
  const arg=args[i];
  if(arg==='--help'){process.stdout.write(help);return null}
  const match=/^--([a-z-]+)(?:=(.*))?$/.exec(arg);
  if(!match||!allowed.has(match[1]))throw Error('Unknown option: '+arg+'\n'+help);
  const value=match[2]??args[++i];
  if(!value||value.startsWith('--'))throw Error('Missing value for '+arg);
  options[match[1]]=value;
 }
 if(!options.baseline)throw Error('--baseline is required\n'+help);
 for(const name of ['trials','warmups','baseline-port','candidate-port',
  'api-delay-ms','revisit','cpu-throttle','timeout-ms']){
  const value=Number(options[name]);
  const minimum=['warmups','api-delay-ms','revisit'].includes(name)?0:1;
  if(!Number.isFinite(value)||value<minimum||
   (name!=='cpu-throttle'&&!Number.isSafeInteger(value)))
   throw Error('Invalid --'+name+': '+options[name]);
  options[name]=value;
 }
 if(options.revisit>1)throw Error('--revisit must be 0 or 1');
 for(const name of ['baseline-port','candidate-port'])
  if(options[name]>65535)throw Error('Invalid TCP port: '+options[name]);
 if(options['baseline-port']===options['candidate-port'])throw Error('Use two distinct ports');
 for(const name of ['baseline','candidate','fixtures','output','executable-path'])
  if(options[name])options[name]=resolve(options[name]);
 options.fixtures??=options.baseline;
 return options;
}

const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const playwrightVersion=createRequire(import.meta.url)('playwright/package.json').version;
const round=value=>Math.round(value*100)/100;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const API='https://ps-build-studio-cloud.bonaqu.workers.dev';
const hostname='pandora-startup-benchmark.test';
const coreDatasets=['meta','classes','skills','items','souls','racialPassives',
 'unison','tables','itemForth'];
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
 '.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
 '.json':'application/json; charset=utf-8','.svg':'image/svg+xml',
 '.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.ico':'image/x-icon',
 '.woff2':'font/woff2'};

function git(root,args){
 try{return execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}
 catch{return null}
}

async function prepareCheckout(label,root,port){
 root=await realpath(root);
 const frozen=new Map();
 // Freeze top-level app code before timing so edits cannot alter a later trial.
 for(const name of (await readdir(root)).sort()){
  if(name==='index.html'||/\.(?:m?js|css)$/.test(name))
   frozen.set('/'+name,await readFile(resolve(root,name)));
 }
 if(!frozen.has('/index.html'))throw Error('No index.html in '+root);
 const version=JSON.parse(await readFile(resolve(root,'site-version.json'),'utf8'));
 const codeManifest=[...frozen].map(([path,bytes])=>({path,bytes:bytes.length,sha256:sha256(bytes)}));
 return {label,root,origin:'http://'+hostname+':'+port,
  loopback:'http://127.0.0.1:'+port,port,frozen,
  metadata:{path:root,head:git(root,['rev-parse','HEAD']),
   workingTree:git(root,['status','--short','--untracked-files=no']),version,
   codeSha256:sha256(JSON.stringify(codeManifest)),codeManifest}};
}

async function loadFixtures(root){
 const directory=resolve(root,'data/os'),catalog=new Map();
 for(const name of (await readdir(directory)).filter(name=>name.endsWith('.json')).sort())
  catalog.set(name==='strings.en.json'?'stringsEn':name.slice(0,-5),
   await readFile(resolve(directory,name)));
 for(const name of coreDatasets)assert.ok(catalog.has(name),'Missing fixture '+name);
 const manifest=[...catalog].map(([name,body])=>({name,bytes:body.length,sha256:sha256(body)}));
 return {catalog,metadata:{path:root,snapshot:'local-startup-benchmark',
  catalogSha256:sha256(JSON.stringify(manifest)),manifest,
  overrides:{values:{}},editorialDefaults:'404: source defaults remain active',
  account:'guest; /api/account/me returns 401'}};
}

async function startServer(checkout){
 const server=createServer(async(req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){
   res.writeHead(405).end('Read-only benchmark');return;
  }
  try{
   const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   const key=path==='/'?'/index.html':path;
   const filename=resolve(checkout.root,'.'+key);
   if(!filename.startsWith(checkout.root+sep)){res.writeHead(403).end();return}
   let body=checkout.frozen.get(key);
   if(!body){
    const canonical=await realpath(filename);
    if(!canonical.startsWith(checkout.root+sep)){res.writeHead(403).end();return}
    body=await readFile(canonical);
   }
   res.writeHead(200,{'content-type':mime[extname(filename)]||'application/octet-stream',
    'cache-control':'no-store','content-length':body.length});
   res.end(req.method==='HEAD'?undefined:body);
  }catch(error){res.writeHead(error.code==='ENOENT'?404:400).end('Not found')}
 });
 await new Promise((resolve,reject)=>{
  server.once('error',reject);server.listen(checkout.port,'127.0.0.1',resolve);
 });
 return server;
}

function instrumentPage(){
 localStorage.setItem('ps-build-lang','ru');
 performance.setResourceTimingBufferSize(4000);
 const state=window.__psStartupBenchmark={verifiedMs:null,unlockedMs:null,
  bookClickMs:null,bookDomMs:null,bookFrameMs:null,trustedClick:false};
 let overlay,main;
 const sample=()=>{
  if(overlay?.dataset.bootCompleted==='1'&&state.verifiedMs===null)
   state.verifiedMs=performance.now();
  if(overlay?.hidden===true&&main&&!main.inert&&state.unlockedMs===null){
   state.unlockedMs=performance.now();watch.disconnect();
  }
 };
 const watch=new MutationObserver(sample);
 const discover=new MutationObserver(attach);
 function attach(){
  if(!overlay&&(overlay=document.getElementById('startupOverlay')))
   watch.observe(overlay,{attributes:true,attributeFilter:['hidden','data-boot-completed']});
  if(!main&&(main=document.querySelector('main')))
   watch.observe(main,{attributes:true,attributeFilter:['inert']});
  if(overlay&&main)discover.disconnect();
  sample();
 }
 discover.observe(document,{childList:true,subtree:true});attach();
 document.addEventListener('click',event=>{
  if(state.bookClickMs!==null||!event.isTrusted||
   !(event.target instanceof Element)||!event.target.closest('#hero,#portraitBookOpen'))return;
  state.bookClickMs=performance.now();state.trustedClick=true;
  const root=document.getElementById('stageAttributes');
  const bookWatch=new MutationObserver(check);
  function check(){
   if(root.hidden||!root.querySelector('.stage-book-page'))return;
   state.bookDomMs=performance.now();bookWatch.disconnect();
   // Two frame callbacks provide a render opportunity. This is a repeatable
   // visible-frame proxy, not a screenshot/physical-display paint timestamp.
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const book=root.querySelector('.stage-book-page');
    if(book&&book.getBoundingClientRect().width>0&&book.getBoundingClientRect().height>0)
     state.bookFrameMs=performance.now();
   }));
  }
  bookWatch.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  check();
 },{capture:true});
}

async function runTrial(browser,checkout,fixtures,options,{storageState=null,captureStorage=false}={}){
 const context=await browser.newContext({viewport:{width:1366,height:850},
  locale:'ru-RU',timezoneId:'UTC',serviceWorkers:'block',
  ...(storageState?{storageState}:{})});
 const errors=[],writes=[],externalBlocked=[],apiReads={};
 const requests=[],statuses=new Map(),requestFailures=new Map(),apiEvents=[];
 let closing=false,traceStart=null;
 const elapsed=()=>traceStart===null?null:round(performance.now()-traceStart);
 const cors={'access-control-allow-origin':'*',
  'access-control-allow-headers':'Content-Type,Authorization',
  'access-control-allow-methods':'GET,OPTIONS',
  'access-control-expose-headers':'X-PS-Catalog-Snapshot,X-PS-Catalog'};
 try{
  await context.addInitScript(instrumentPage);
  const handleRoute=async route=>{
   const req=route.request(),url=new URL(req.url()),method=req.method();
   if(!['GET','HEAD','OPTIONS'].includes(method)){
    writes.push({url:req.url(),method});return route.abort('blockedbyclient');
   }
   // Keep the browser's public origin while using a real local HTTP response.
   // Network-level URL rewriting also works on hosts that force a DNS proxy;
   // unlike route.fetch/fulfill it does not buffer/rewrite the app source.
   if(url.origin===checkout.origin)
    return route.continue({url:checkout.loopback+url.pathname+url.search});
   if(url.origin!==API){externalBlocked.push(req.url());return route.abort('blockedbyclient')}
   if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
   apiReads[url.pathname]=(apiReads[url.pathname]||0)+1;
   const event={path:url.pathname,startMs:elapsed(),status:null,fulfilledMs:null};
   apiEvents.push(event);
   if(options['api-delay-ms'])await pause(options['api-delay-ms']);
   const reply=async(value,status=200,extra={})=>{
    event.status=status;
    await route.fulfill({status,
     headers:{...cors,...extra},contentType:'application/json',
     body:Buffer.isBuffer(value)?value:JSON.stringify(value)});
    event.fulfilledMs=elapsed();
   };
   if(url.pathname==='/api/editorial-defaults')return reply({error:'not available'},404);
   if(url.pathname==='/api/overrides')return reply({values:{}});
   if(url.pathname==='/api/account/me')return reply({error:'Sign in required'},401);
   if(url.pathname==='/api/library')return reply({records:[]});
   const match=/^\/api\/catalog\/([A-Za-z0-9]+)\.json$/.exec(url.pathname);
   const body=match&&fixtures.catalog.get(match[1]);
   if(body)return reply(body,200,{'x-ps-catalog':'d1',
    'x-ps-catalog-snapshot':fixtures.metadata.snapshot});
   return reply({error:'missing local fixture'},404);
  };
  await context.route('**/*',route=>handleRoute(route).catch(error=>{
   // A delayed optional fixture can be cancelled after all measured marks.
   // Keep the interception installed until close; never expose real API URLs.
   if(!closing)throw error;
  }));
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(String(error.message)));
  page.on('request',req=>{
   const url=new URL(req.url());
   // route.continue({url}) may change req.url() later. Resource Timing keeps
   // the original browser URL, so retain it at request creation.
   if(url.origin===checkout.origin&&/\.(?:m?js|css)$/.test(url.pathname))
    requests.push({request:req,url:req.url()});
  });
  page.on('response',response=>statuses.set(response.request(),response.status()));
  page.on('requestfailed',req=>requestFailures.set(req,req.failure()?.errorText));
  const cdp=await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:options['cpu-throttle']});
  traceStart=performance.now();
  await page.goto(checkout.origin+'/',{waitUntil:'commit',timeout:options['timeout-ms']});
  await page.waitForFunction(()=>window.__psStartupBenchmark?.unlockedMs!==null&&
   window.__psStartupBenchmark?.unlockedMs!==undefined,null,{timeout:options['timeout-ms']});
  await page.locator('#hero').click({timeout:options['timeout-ms']});
  await page.waitForFunction(()=>window.__psStartupBenchmark?.bookFrameMs!==null&&
   window.__psStartupBenchmark?.bookFrameMs!==undefined,null,{timeout:options['timeout-ms']});
  const observed=await page.evaluate(()=>({
   marks:window.__psStartupBenchmark,timeOrigin:performance.timeOrigin,
   navigation:performance.getEntriesByType('navigation')[0]?.toJSON(),
   resources:performance.getEntriesByType('resource').map(row=>row.toJSON()),
   gate:typeof window.PandoraStudioOnlineGate?.inspect==='function',
   mainInert:document.querySelector('main')?.inert===true,
   level:document.querySelector('#levelOut')?.textContent?.trim(),
   races:document.querySelector('#raceGrid')?.children.length||0,
   bookTextLength:document.querySelector('#stageBookPanel')?.textContent?.trim().length||0
  }));
  assert.equal(observed.gate,true,'Public startup must keep the D1 gate');
  assert.equal(observed.mainInert,false,'Verified editor must unlock');
  assert.equal(observed.level,'1');assert.ok(observed.races>0);
  assert.ok(observed.bookTextLength>0,'First Book must contain results');
  assert.ok(observed.marks.trustedClick,'Book requires a trusted browser click');
  assert.ok(Number.isFinite(observed.marks.verifiedMs)&&observed.marks.verifiedMs>0,
   'A verified startup marker is required');
  for(const name of coreDatasets)
   assert.ok(apiReads['/api/catalog/'+name+'.json']>0,'Missing public fixture read '+name);
  assert.ok(apiReads['/api/overrides']>=2,'Both startup override checks must complete');
  assert.deepEqual(writes,[],'No write request may be attempted');
  assert.deepEqual(errors,[],'App JavaScript errors invalidate the sample');
  const timingQueues=new Map();
  for(const resource of observed.resources){
   if(!timingQueues.has(resource.name))timingQueues.set(resource.name,[]);
   timingQueues.get(resource.name).push(resource);
  }
  const assets=[];
  for(const {request:req,url:originalUrl} of requests){
   assert.equal(requestFailures.has(req),false,'Failed code asset '+originalUrl);
   assert.equal(statuses.get(req),200,'Non-200 code asset '+originalUrl);
   const url=new URL(originalUrl),timing=timingQueues.get(originalUrl)?.shift();
   const source=checkout.frozen.get(url.pathname)||await readFile(resolve(checkout.root,'.'+url.pathname));
   assets.push({path:url.pathname+url.search,type:extname(url.pathname)==='.css'?'css':'js',
    startMs:round(timing?.startTime??req.timing().startTime-observed.timeOrigin),
    responseEndMs:timing?round(timing.responseEnd):null,sourceBytes:source.length,
    encodedBodyBytes:timing?.encodedBodySize??null,
    decodedBodyBytes:timing?.decodedBodySize??null,
    resourceTimingTransferBytes:timing?.transferSize??null});
  }
  const stage=(from,to)=>{
   const selected=assets.filter(asset=>asset.startMs>from&&asset.startMs<=to);
   const summarize=type=>{
    const rows=selected.filter(asset=>asset.type===type);
    const complete=rows.filter(asset=>asset.responseEndMs!==null&&asset.responseEndMs<=to);
    return {requests:rows.length,sourceBytes:rows.reduce((sum,row)=>sum+row.sourceBytes,0),
     completedRequests:complete.length,
     decodedBodyBytes:complete.reduce((sum,row)=>sum+(row.decodedBodyBytes||0),0),
     encodedBodyBytes:complete.reduce((sum,row)=>sum+(row.encodedBodyBytes||0),0),
     resourceTimingTransferBytes:complete.reduce((sum,row)=>sum+(row.resourceTimingTransferBytes||0),0)};
   };
   return {js:summarize('js'),css:summarize('css')};
  };
  const marks=observed.marks;
  const sample={timingsMs:{verified:round(marks.verifiedMs),unlocked:round(marks.unlockedMs),
   domContentLoaded:round(observed.navigation.domContentLoadedEventEnd),
   clickAfterUnlock:round(marks.bookClickMs-marks.unlockedMs),
   firstBookDom:round(marks.bookDomMs-marks.bookClickMs),
   firstBookFrame:round(marks.bookFrameMs-marks.bookClickMs)},
   marks:Object.fromEntries(Object.entries(marks).filter(([key])=>key.endsWith('Ms'))
    .map(([key,value])=>[key,round(value)])),
   startup:stage(-Infinity,marks.unlockedMs),
   afterUnlockThroughBook:stage(marks.unlockedMs,marks.bookFrameMs),
   throughFirstBook:stage(-Infinity,marks.bookFrameMs),
   assets,apiReads:{...apiReads},apiEvents:apiEvents.map(event=>({...event})),
   externalBlocked:[...new Set(externalBlocked)].sort(),
   pageErrors:errors,writeAttempts:writes};
  // In-memory fixture state only. It must not be included in samples or logs.
  const saved=captureStorage?await context.storageState():null;
  return {sample,storageState:saved};
 }finally{closing=true;await context.close()}
}

function stats(values){
 const sorted=values.toSorted((a,b)=>a-b),mid=Math.floor(sorted.length/2);
 return {median:round(sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2),
  min:round(sorted[0]),max:round(sorted.at(-1)),samples:values};
}

function summarize(trials){
 const result={timingsMs:{},startup:{},afterUnlockThroughBook:{},throughFirstBook:{}};
 for(const key of Object.keys(trials[0].timingsMs))
  result.timingsMs[key]=stats(trials.map(trial=>trial.timingsMs[key]));
 for(const stage of ['startup','afterUnlockThroughBook','throughFirstBook']){
  for(const type of ['js','css']){
   result[stage][type]={};
   for(const key of Object.keys(trials[0][stage][type]))
    result[stage][type][key]=stats(trials.map(trial=>trial[stage][type][key]));
  }
 }
 return result;
}

async function main(){
 const options=parseArgs(process.argv.slice(2));if(!options)return;
 const startedAt=new Date().toISOString();
 const baseline=await prepareCheckout('baseline',options.baseline,options['baseline-port']);
 const candidate=await prepareCheckout('candidate',options.candidate,options['candidate-port']);
 const fixtures=await loadFixtures(options.fixtures);
 const servers=[],trials={baseline:[],candidate:[]},revisits={baseline:[],candidate:[]},executionOrder=[];
 let browser;
 try{
  for(const checkout of [baseline,candidate])servers.push(await startServer(checkout));
  browser=await chromium.launch({headless:true,
   ...(options['executable-path']?{executablePath:options['executable-path']}:{}),
   args:['--no-proxy-server']});
  for(let pair=0;pair<options.warmups+options.trials;pair++){
   const warmup=pair<options.warmups;
   const measuredPair=pair-options.warmups;
   const order=(warmup?pair:measuredPair)%2?[candidate,baseline]:[baseline,candidate];
   for(const checkout of order){
    const {sample,storageState}=await runTrial(browser,checkout,fixtures,options,{captureStorage:Boolean(options.revisit)});
    const sequence={kind:warmup?'warmup':'measured',pair:warmup?pair+1:measuredPair+1,
     checkout:checkout.label,phase:'fresh-storage'};
    executionOrder.push(sequence);
    if(!warmup)trials[checkout.label].push({...sequence,...sample});
    console.error(`${sequence.kind} ${sequence.pair} ${checkout.label}: `+
     `unlock ${sample.timingsMs.unlocked} ms; first Book ${sample.timingsMs.firstBookFrame} ms; `+
     `startup JS ${sample.startup.js.sourceBytes} B / ${sample.startup.js.requests} requests`);
    if(options.revisit){
     assert.ok(storageState,'First visit must provide a fixture storage state');
     const {sample:repeat}=await runTrial(browser,checkout,fixtures,options,{storageState});
     const repeatSequence={...sequence,phase:'persisted-storage'};
     executionOrder.push(repeatSequence);
     if(!warmup)revisits[checkout.label].push({...repeatSequence,...repeat});
     console.error(`${sequence.kind} ${sequence.pair} ${checkout.label} revisit: `+
      `unlock ${repeat.timingsMs.unlocked} ms; first Book ${repeat.timingsMs.firstBookFrame} ms`);
    }
   }
  }
  const summary={baseline:summarize(trials.baseline),candidate:summarize(trials.candidate)};
  const pairedDifferenceMs={};
  for(const key of Object.keys(trials.baseline[0].timingsMs))
   pairedDifferenceMs[key]=stats(trials.candidate.map((sample,index)=>
    round(sample.timingsMs[key]-trials.baseline[index].timingsMs[key])));
  const revisitSummary=options.revisit?{
   baseline:summarize(revisits.baseline),candidate:summarize(revisits.candidate),
   repeatMinusFreshUnlockMs:Object.fromEntries(['baseline','candidate'].map(label=>[label,
    stats(revisits[label].map((row,i)=>round(row.timingsMs.unlocked-trials[label][i].timingsMs.unlocked)))])),
   candidateMinusBaselineUnlockMs:stats(revisits.candidate.map((row,i)=>
    round(row.timingsMs.unlocked-revisits.baseline[i].timingsMs.unlocked)))
  }:null;
  const report={formatVersion:2,startedAt,finishedAt:new Date().toISOString(),options,
   benchmarkSha256:sha256(await readFile(fileURLToPath(import.meta.url))),
   environment:{node:process.version,playwright:playwrightVersion,
    chromium:browser.version(),platform:platform(),
    osRelease:release(),arch:arch(),cpu:cpus()[0]?.model,logicalCpus:cpus().length,
    totalMemoryBytes:totalmem(),freeMemoryBytesAtEnd:freemem(),viewport:{width:1366,height:850}},
   methodology:{page:'guest, RU, level 1, empty browser storage',
    code:'unchanged app files frozen in memory before all trials; public .test URLs continued over local uncompressed HTTP without changing the browser origin',
    cache:'fresh isolated context per navigation; HTTP cache disabled; service workers blocked',
    revisit:'optional new context seeded with first visit storageState; sessionStorage and HTTP cache not carried over; state never reported',
    apiTrace:'fixture GET route receipt and fulfill completion; Node monotonic elapsed from page.goto call; not a browser Resource Timing clock; pending calls may have null completion',
    process:'one fresh headless Chromium process for the full run; OS/browser process warm after warmups',
    order:'sequential, alternating A/B and B/A measured pairs',
    fixtures:'same in-memory catalog, empty overrides and guest API responses for both checkouts',
    verified:'navigation start to observed data-boot-completed=1',
    unlocked:'navigation start to observed hidden startupOverlay and non-inert main',
    firstBookDom:'trusted hero click capture to populated Book DOM mutation',
    firstBookFrame:'trusted hero click capture to second animation frame with nonzero Book bounds',
    assets:'same-origin JS/CSS requests begun by each milestone; sourceBytes are uncompressed response bodies; completion and Resource Timing byte totals are reported separately',
    transferBytes:'Resource Timing accounting, not an exact TCP/HTTP wire capture',
    pairedDifference:'candidate minus baseline within each measured pair; negative is lower',
    limits:'local fixture/API scheduling, no production CDN/Worker/RTT/compression or real user device; no timing pass/fail threshold'},
   checkouts:{baseline:baseline.metadata,candidate:candidate.metadata},fixtures:fixtures.metadata,
   executionOrder,summary,pairedDifferenceMs,trials,
   ...(revisitSummary?{revisit:{summary:revisitSummary,trials:revisits}}:{})};
  const json=JSON.stringify(report,null,2)+'\n';
  if(options.output){await mkdir(dirname(options.output),{recursive:true});await writeFile(options.output,json)}
  else process.stdout.write(json);
  for(const label of ['baseline','candidate']){
   const row=summary[label],format=value=>`${value.median} [${value.min}, ${value.max}]`;
   console.error(`${label} median [min, max]: unlock ${format(row.timingsMs.unlocked)} ms; `+
    `first Book ${format(row.timingsMs.firstBookFrame)} ms; `+
    `startup JS ${row.startup.js.sourceBytes.median} B; CSS ${row.startup.css.sourceBytes.median} B`);
  }
  console.error('Paired candidate-minus-baseline unlock median: '+pairedDifferenceMs.unlocked.median+' ms');
  if(revisitSummary)console.error('REVISIT_SUMMARY '+JSON.stringify({
   baselineUnlockMs:revisitSummary.baseline.timingsMs.unlocked,
   candidateUnlockMs:revisitSummary.candidate.timingsMs.unlocked,
   candidateMinusBaselineUnlockMs:revisitSummary.candidateMinusBaselineUnlockMs,
   repeatMinusFreshUnlockMs:revisitSummary.repeatMinusFreshUnlockMs}));
  console.error('Complete JSON report: '+(options.output||'stdout'));
 }finally{
  if(browser)await browser.close();
  await Promise.all(servers.map(server=>new Promise(resolve=>{
   server.closeAllConnections();server.close(resolve);
  })));
 }
}

main().catch(error=>{console.error(error.stack||error);process.exitCode=1});
