import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('pandora-studio-app.js');
const between=(from,to)=>{
 const start=app.indexOf(from),end=app.indexOf(to,start+from.length);
 assert.ok(start>=0&&end>start,'Expected exact source boundaries: '+from+' / '+to);
 return app.slice(start,end);
};

test('startup checks verified D1 snapshot before unlocking the editor',()=>{
 const boot=between('async function startStudio({archive=false}={}){',
  "$('startupRetry').onclick=");
 assert.match(boot,/loadCatalog\(\{archive,commit:false,signal:bootSignal\}\)/);
 assert.match(boot,/installStartupOverrides\(outcome\.values\)/);
 assert.match(boot,/expectedSnapshot:activeCatalogSnapshot/);
 assert.match(boot,/expectedOverrides:override/);
 assert.match(boot,/expectedCounts:catalogSource\?\.meta\?\.counts/);
 assert.match(boot,/if\(confirmed\.status!=='ready'\)throw Error/);
 assert.ok(boot.indexOf("if(confirmed.status!=='ready')")<
  boot.indexOf('studioLiveReady=!archive'));
 assert.ok(boot.indexOf('studioLiveReady=!archive')<
  boot.indexOf('startupDone()'));
});

test('mandatory static skill identities start concurrently with nine core D1 datasets',()=>{
 const boot=between('async function startStudio({archive=false}={}){',
  "$('startupRetry').onclick=");
 assert.match(boot,/const skillLabelsPending=untilStartup\(\(\)=>ensureSkillLabelsReady\(\)\)/);
 assert.match(boot,/\.then\(\(\)=>\(\{ok:true\}\),error=>\(\{ok:false,error\}\)\)/);
 assert.ok(boot.indexOf('const skillLabelsPending=')<
  boot.indexOf('const loaded=await untilStartup(()=>loadCatalog('));
 assert.ok(boot.indexOf('const loaded=')<
  boot.indexOf('const skillLabelsOutcome=await untilStartup(()=>skillLabelsPending)'));
 assert.match(boot,/if\(!skillLabelsOutcome\.ok\)throw skillLabelsOutcome\.error/);
 assert.match(boot,/await untilStartup\(\(\)=>editorialReady\)/);
});

test('non-committed public catalog skips tentative render; fixture and owned refresh still render',()=>{
 const catalog=between('async function loadCatalog({archive=false,commit=true,signal=null}={}){',
  '\nlet ownerWikiRefreshId=0;');
 assert.match(catalog,/const names=\['meta','classes','skills','items','souls','racialPassives',/);
 assert.match(catalog,/window\.PandoraWikiCatalog\.validateCharacterCatalog\(data\)/);
 assert.match(catalog,/window\.PandoraWikiCatalog\.validateCharacterExtras\(data\)/);
 assert.match(catalog,/window\.PandoraWikiCatalog\.validateCharacterTables\(data\.tables\)/);
 assert.match(catalog,/applyGameLocale\(\{redraw:commit\|\|archive,persistReconciled:commit\}\)/);
 assert.match(catalog,/if\(commit\)persist\(\)/);
 // Render implementation itself must remain unmodified, including typed
 // numeric results and equipment/state reconciliation.
 assert.match(app,/function applyGameLocale\(\{redraw=true,persistReconciled=true\}=\{\}\)/);
 assert.match(app,/if\(redraw\)render\(\)/);
});

test('startup copy prefetch is separate from application and final checkpoint',()=>{
 const boot=between('async function startStudio({archive=false}={}){',
  "$('startupRetry').onclick=");
 const refresh=between('async function refreshOwnerCatalog({persistReconciled=true}={}){',
  '\nfunction applyPlannerOverride(');
 // Owner edits after startup still refresh immediately.
 assert.match(refresh,/applyPlannerOverride\(/);
 assert.match(refresh,/applyGameLocale\(\{redraw:false,persistReconciled\}\)/);
 assert.match(refresh,/else render\(\)/);
 assert.ok(boot.indexOf('const overridesPending=')<boot.indexOf('const loaded=await'));
 assert.ok(boot.indexOf('await untilStartup(()=>editorialReady);')<
  boot.indexOf('installStartupOverrides(outcome.values)'));
 assert.ok(boot.indexOf('installStartupOverrides(outcome.values)')<
  boot.indexOf('expectedOverrides:override'));
 assert.ok(boot.indexOf("if(confirmed.status!=='ready')")<
  boot.indexOf('applyGameLocale({persistReconciled:false});'));
 assert.match(boot,/overridesController\.abort\(\)/);
 assert.match(read('tests/browser-smoke.mjs'),/boot-critical-path-1084/);
});

function startupCopy(fetcher){
 const gate={};
 Function('window',read('pandora-studio-online-gate.js'))(gate);
 const window={...gate,PandoraStudioLiveRead:{get:fetcher},
  PandoraLevelProgression:{KEY:'planner'}};
 const calls=[];
 const source=between('async function readStartupOverrides(signal){',"\n$('originTabs').onclick");
 const api=Function('window','API','applyPlannerOverride','invalidateWikiCatalog',
  'let override={};'+source+
  ';return {readStartupOverrides,installStartupOverrides,copy:()=>override};')(
  window,'https://fixture.test',value=>calls.push(['planner',value]),
  ()=>calls.push(['invalidate']));
 return {...api,calls};
}
test('real startup copy reader has no install side effects; installs only on explicit call',async()=>{
 const values={planner:'verified planner value',caption:'owner text'};
 const api=startupCopy(async(url,options)=>{
  assert.equal(url,'https://fixture.test/api/overrides');
  assert.equal(options.cache,'no-store');
  assert.equal(options.signal.aborted,false);
  return {ok:true,json:async()=>({values})};
 });
 const copy=await api.readStartupOverrides(new AbortController().signal);
 assert.deepEqual(copy,values);
 assert.deepEqual(api.copy(),{});
 assert.deepEqual(api.calls,[]);
 api.installStartupOverrides(copy);
 assert.equal(api.copy(),values);
 assert.deepEqual(api.calls,[['planner','verified planner value'],['invalidate']]);
});
test('real startup copy reader rejects HTTP failures and invalid copy shapes',async()=>{
 for(const bad of [null,{},[],{values:null},{values:[]},{values:'bad'}]){
  const api=startupCopy(async()=>({ok:true,json:async()=>bad}));
  await assert.rejects(api.readStartupOverrides(new AbortController().signal),/Incomplete owner copy/);
  assert.deepEqual(api.calls,[]);
 }
 const api=startupCopy(async()=>({ok:false,status:503}));
 await assert.rejects(api.readStartupOverrides(new AbortController().signal),/503/);
 assert.deepEqual(api.calls,[]);
});
test('startup copy cancellation settles even if its JSON adapter ignores abort',async()=>{
 let began,release;
 const bodyStarted=new Promise(resolve=>{began=resolve});
 const api=startupCopy(async()=>({ok:true,json:()=>{
  began();return new Promise(resolve=>{release=resolve});
 }}));
 const controller=new AbortController();
 const pending=api.readStartupOverrides(controller.signal);
 await bodyStarted;
 controller.abort(Error('discarded startup'));
 await assert.rejects(pending,/discarded startup/);
 release({values:{caption:'late'}});
 await Promise.resolve();
 assert.deepEqual(api.copy(),{});
 assert.deepEqual(api.calls,[]);
});
