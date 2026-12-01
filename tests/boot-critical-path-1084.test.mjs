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
 assert.match(boot,/loadOverrides\(\{strict:true,commit:false,signal:bootSignal\}\)/);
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

test('live-only owner override pass retains real UI render and game-text override priority',()=>{
 const refresh=between('async function refreshOwnerCatalog({persistReconciled=true}={}){',
  '\nfunction applyPlannerOverride(');
 const override=between('async function loadOverrides({strict=false,commit=true,signal=null}={}){',
  "\n$('originTabs').onclick");
 assert.match(refresh,/applyPlannerOverride\(/);
 assert.match(refresh,/applyGameLocale\(\{redraw:false,persistReconciled\}\)/);
 assert.match(refresh,/else render\(\)/);
 assert.match(override,/await apiRequest\('\/api\/overrides'/);
 assert.match(override,/await refreshOwnerCatalog\(\{persistReconciled:commit\}\)/);
 assert.match(override,/if\(strict\)throw Error/);
 assert.match(read('tests/browser-smoke.mjs'),/boot-critical-path-1084/);
 const browser=read('tests/browser-boot-critical-path-1084.mjs');
 assert.match(browser,/labelStartedAt<lastBaseDatasetAt/);
 assert.match(browser,/assert\.equal\(state\.catalogPassRenders,0/);
 assert.match(browser,/assert\.equal\(writes,0/);
});
