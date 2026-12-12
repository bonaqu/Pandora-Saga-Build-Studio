import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../pandora-studio-app.js',import.meta.url),'utf8');
// Execute the real online checkpoint helper with this isolated loader.
const gateHost={};
Function('window',readFileSync(new URL('../pandora-studio-online-gate.js',import.meta.url),'utf8'))(gateHost);
const cut=(start,end)=>{
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,'Unable to isolate source-backed catalog loader');
 return source.slice(a,b);
};

// Test the actual production functions against synthetic HTTP responses,
// not merely a regex in source. They reject *before* mutating game state.
const coreCode=cut('async function loadCatalog({archive=false,commit=true,signal=null}={})',
 'let ownerWikiRefreshId=0;');
function core(fetcher){
 // Isolated production-loader evaluation: emulate the registered GET transport
 // without weakening the real browser's full retry and concurrency tests.
 const window={PandoraStudioOnlineGate:gateHost.PandoraStudioOnlineGate,
  PandoraStudioLiveRead:{
  mapLimit:(items,_limit,mapper)=>{
   // Keep this synthetic source-integrity fixture exhaustive; the real
   // aborting transport is exercised separately by live-d1-retry tests.
   const signal=new AbortController().signal;
   return Promise.all(items.map((item,index)=>mapper(item,index,signal)));
  },
  get:(url,opts)=>fetcher(url,opts)
 }};
 return new Function('window','fetch','AbortSignal','API','catalogLoadVersion',
  coreCode+'\nreturn loadCatalog;')(window,fetcher,AbortSignal,'https://worker.invalid',0);
}
const englishDeclarations=cut('let englishCatalogPending=', 'async function ensureEnglishCatalog(');
const englishCode=cut('async function ensureEnglishCatalog(',
 'async function loadCatalog({archive=false,commit=true,signal=null}={})');
const locales=['items','skills','monsters','souls','classes'];
function english(fetcher,archive=false){
 const catalog={meta:{localeCounts:{en:Object.fromEntries(locales.map(x=>[x,0]))}}};
 const window={PandoraStudioOnlineGate:gateHost.PandoraStudioOnlineGate,
  PandoraStudioLiveRead:{get:(url,opts)=>fetcher(url,opts)}};
 return new Function('window','fetch','AbortSignal','API','catalogSource',
  'catalogArchived','officialEnglish',
  'activeCatalogSnapshot','lang','applyGameLocale',
  englishDeclarations+englishCode+'\nreturn ensureEnglishCatalog;')(
   window,fetcher,AbortSignal,'https://worker.invalid',catalog,archive,null,
   archive?null:'ps-test-snapshot','ru',()=>{});
}
const response=({kind='d1',snapshot='ps-test-snapshot',data={}}={})=>({
 ok:true,status:200,
 headers:{get:key=>key==='x-ps-catalog'?kind:
  key==='x-ps-catalog-snapshot'?snapshot:null},
 json:async()=>data
});

test('character build loader refuses one forged source among matching D1 snapshots',async()=>{
 const requests=[];
 const loader=core(async url=>{
  requests.push(url);
  return response({kind:url.endsWith('/items.json')?'archive':'d1'});
 });
 await assert.rejects(loader({archive:false}),
  /Игровой каталог items: источник D1 не подтверждён/);
 assert.equal(requests.length,9,
  'The calculator must check all nine canonical source datasets');
 assert.equal(requests.every(url=>url.startsWith('https://worker.invalid/api/catalog/')),true);
});

test('character build loader requires explicit D1 header even for plausible snapshot',async()=>{
 const loader=core(async()=>response({kind:null}));
 await assert.rejects(loader({archive:false}),/источник D1 не подтверждён/);
});

test('explicit saved offline game catalog can still omit D1 header',async()=>{
 const loader=core(async()=>response({kind:null,snapshot:null}));
 await assert.rejects(loader({archive:true}),
  error=>/Неполный каталог/.test(error.message)&&
   !/источник D1/.test(error.message));
});

test('English translation refuses forged D1 provenance before parsing a source',async()=>{
 let reads=0,parses=0;
 const loader=english(async url=>{
  reads++;
  assert.equal(url,'https://worker.invalid/api/catalog/stringsEn.json');
  const upstream=response({kind:'archive'});
  upstream.json=async()=>{parses++;return {}};
  return upstream;
 });
 await assert.rejects(loader(),/Английский каталог: источник D1 не подтверждён/);
 assert.equal(reads,1);
 assert.equal(parses,0,'Untrusted translation must never overwrite the UI dictionary');
});

test('explicit offline English archive bypasses D1 origin but validates locale counts',async()=>{
 const data={locale:'en',...Object.fromEntries(locales.map(x=>[x,{}]))};
 const loader=english(async url=>{
  assert.equal(url,'./data/os/strings.en.json');
  return response({kind:null,snapshot:null,data});
 },true);
 assert.deepEqual(await loader(),data);
});

test('confirmed English provenance still requires the active D1 snapshot',async()=>{
 const loader=english(async()=>response({kind:'d1',snapshot:'ps-other'}));
 await assert.rejects(loader(),/Версия английского перевода не совпадает/);
});


function englishGenerationFixture(fetcher){
 const counts=Object.fromEntries(locales.map(key=>[key,0]));
 const window={PandoraStudioOnlineGate:gateHost.PandoraStudioOnlineGate,
  PandoraStudioLiveRead:{get:fetcher}};
 return Function('window','API','fetch','AbortSignal','counts',`
  let catalogSource={meta:{localeCounts:{en:counts}}},catalogArchived=false,
   officialEnglish=null,activeCatalogSnapshot='snapshot-a',lang='en';
  const applied=[],persistence=[];
  const applyGameLocale=options=>{
   applied.push(officialEnglishSnapshot);persistence.push(options.persistReconciled);
  };
  ${englishDeclarations}${englishCode}
  return {ensureEnglishCatalog,replace:snapshot=>{
   activeCatalogSnapshot=snapshot;officialEnglish=null;officialEnglishSnapshot=null;
  },read:()=>({officialEnglish,officialEnglishSnapshot,applied,persistence})};
 `)(window,'https://worker.invalid',fetcher,AbortSignal,counts);
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const englishData=()=>({locale:'en',...Object.fromEntries(locales.map(key=>[key,{}]))});

test('new English snapshot replaces pending old work without accepting its late response',async()=>{
 const calls=[];
 const runtime=englishGenerationFixture((_url,options)=>new Promise(resolve=>{
  calls.push({signal:options.signal,resolve});
 }));
 const first=runtime.ensureEnglishCatalog().then(value=>({value}),error=>({error}));
 await tick();
 runtime.replace('snapshot-b');
 const second=runtime.ensureEnglishCatalog().then(value=>({value}),error=>({error}));
 await tick();
 try{
  assert.equal(calls.length,2,'A new snapshot must request its own English catalog');
  assert.equal(calls[0].signal.aborted,true,'Obsolete English transfer is cancelled');
  assert.ok((await first).error,'Discarded work must not complete as a valid empty catalog');
  const same=runtime.ensureEnglishCatalog();
  await tick();
  assert.equal(calls.length,2,'Old finally must not clear the newer pending request');
  calls[1].resolve(response({snapshot:'snapshot-b',data:englishData()}));
  assert.deepEqual((await second).value,englishData());
  assert.deepEqual(await same,englishData());
  calls[0].resolve(response({snapshot:'snapshot-a',data:englishData()}));
  await tick();
  assert.equal(runtime.read().officialEnglishSnapshot,'snapshot-b');
  assert.deepEqual(runtime.read().applied,['snapshot-b']);
 }finally{
  for(const [index,call] of calls.entries())call.resolve(response({
   snapshot:index?'snapshot-b':'snapshot-a',data:englishData()
  }));
  await Promise.all([first,second]);
 }
});

test('boot cancellation releases pending English work and immediate same-snapshot retry owns it',async()=>{
 const controller=new AbortController(),calls=[];
 const runtime=englishGenerationFixture((_url,options)=>new Promise(resolve=>{
  calls.push({signal:options.signal,resolve});
 }));
 const first=runtime.ensureEnglishCatalog({signal:controller.signal})
  .then(value=>({value}),error=>({error}));
 await tick();
 controller.abort(Error('Old startup cancelled'));
 const second=runtime.ensureEnglishCatalog().then(value=>({value}),error=>({error}));
 await tick();
 try{
  assert.equal(calls[0].signal.aborted,true,'Overall boot signal must reach English reads');
  assert.equal(calls.length,2,'An aborted pending promise must not poison an immediate retry');
  assert.match((await first).error?.message||'',/Old startup cancelled/);
  const same=runtime.ensureEnglishCatalog();
  await tick();
  assert.equal(calls.length,2);
  calls[1].resolve(response({snapshot:'snapshot-a',data:englishData()}));
  assert.deepEqual((await second).value,englishData());
  assert.deepEqual(await same,englishData());
  assert.equal(runtime.read().officialEnglishSnapshot,'snapshot-a');
  assert.deepEqual(runtime.read().applied,['snapshot-a']);
 }finally{
  for(const call of calls)call.resolve(response({snapshot:'snapshot-a',data:englishData()}));
  await Promise.all([first,second]);
 }
});


test('same-snapshot English waiters obey their own abort and retain the strictest persistence intent',async()=>{
 for(const firstPersists of [true,false]){
  const controller=new AbortController(),calls=[];
  const runtime=englishGenerationFixture((_url,options)=>new Promise(resolve=>{
   calls.push({signal:options.signal,resolve});
  }));
  const first=runtime.ensureEnglishCatalog({persistReconciled:firstPersists})
   .then(value=>({value}),error=>({error}));
  await tick();
  const second=runtime.ensureEnglishCatalog({persistReconciled:!firstPersists,
   signal:controller.signal}).then(value=>({value}),error=>({error}));
  await tick();
  controller.abort(Error('Shared English waiter cancelled'));
  let timeout;
  try{
   const outcome=await Promise.race([second,new Promise(resolve=>{
    timeout=setTimeout(()=>resolve({waiting:true}),40);
   })]);
   assert.match(outcome.error?.message||'',/Shared English waiter cancelled/,
    'An aborted waiter must not await or accept a response for another caller');
   assert.equal(calls.length,1,'Compatible same-snapshot consumers share one transfer');
   assert.equal(calls[0].signal.aborted,false,
    'Cancelling one waiter must preserve the request still needed by another caller');
   calls[0].resolve(response({snapshot:'snapshot-a',data:englishData()}));
   assert.deepEqual((await first).value,englishData());
   assert.deepEqual(runtime.read().persistence,[false],
    'A nonpersisting startup intent must not be weakened by a shared consumer');
  }finally{
   clearTimeout(timeout);
   for(const call of calls)call.resolve(response({snapshot:'snapshot-a',data:englishData()}));
   await Promise.all([first,second]);
  }
 }
});
