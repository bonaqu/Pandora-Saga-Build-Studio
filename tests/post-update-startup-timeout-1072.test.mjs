import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('pandora-studio-app.js');
const gate={};
Function('window',read('pandora-studio-online-gate.js'))(gate);
const source=app.slice(app.indexOf('let skillLabelsReady=null;'),app.indexOf('// Published Pages never silently'));
function create(readAsset,delay=8){
 // Node's native AbortSignal.timeout is unref'ed: hold the event loop for
 // synthetic pending adapters, otherwise test runner cancels the scenario.
 const signal={timeout:()=>{
  const controller=new AbortController();
  setTimeout(()=>controller.abort(new DOMException('Timed out','TimeoutError')),delay);
  return controller.signal;
 }};
 const window={PandoraStudioOnlineGate:gate.PandoraStudioOnlineGate,
  PandoraStudioLiveRead:{get:readAsset}};
 const instance=Function('window','AbortSignal','approvedSkillIdNames',
  source+';return {ensureSkillLabelsReady};')(window,signal,null);
 return instance.ensureSkillLabelsReady;
}
test('static mapping fetch that ignores abort cannot hang startup',async()=>{
 const get=create(()=>new Promise(()=>{}));
 await assert.rejects(get(),/aborted|timed out|operation/i);
});
test('timeout during response.json is bounded, not just response headers',async()=>{
 const get=create(async()=>({ok:true,json:()=>new Promise(()=>{})}));
 await assert.rejects(get(),/aborted|timed out|operation/i);
});
test('failed static localization retries instead of poisoning all future boots',async()=>{
 let calls=0;
 const get=create(()=>{
  calls++;
  if(calls===1)return new Promise(()=>{});
  return Promise.resolve({ok:true,json:()=>({originalEntries:205,skillLabelsById:{'1':'Source'}})});
 });
 await assert.rejects(get(),/aborted|timed out|operation/i);
 await assert.doesNotReject(get());
 assert.equal(calls,2);
});
test('live bootstrap has overall deadline and passes cancellation to all catalog downloads',()=>{
 assert.match(app,/const bootSignal=AbortSignal\.timeout\(105000\)/);
 assert.match(app,/await untilStartup\(\(\)=>loadCatalog\(\{archive,commit:false,signal:bootSignal\}\)\)/);
 assert.match(app,/\},\{signal\}\);\n if\(signal\?\.aborted\)/);
 assert.match(app,/const skillLabelsPending=untilStartup\(\(\)=>ensureSkillLabelsReady\(\)\)/);
 assert.match(app,/\.then\(\(\)=>\(\{ok:true\}\),error=>\(\{ok:false,error\}\)\)/);
 assert.match(app,/const skillLabelsOutcome=await untilStartup\(\(\)=>skillLabelsPending\)/);
 assert.match(app,/if\(!skillLabelsOutcome\.ok\)throw skillLabelsOutcome\.error/);
 assert.match(app,/await untilStartup\(\(\)=>loadWiki\(\)\)/);
 assert.match(app,/signal:AbortSignal\.any\(\[bootSignal,AbortSignal\.timeout\(30000\)\]\)/);
 assert.match(app,/if\(bootSignal\.aborted\)\{catalogLoadVersion\+\+;wikiLoadController\?\.abort\(\)\}/);
});
test('failed startup remains blocking, offers retry and never enables offline catalog',()=>{
 assert.match(app,/startupError\(error\)/);
 assert.match(app,/Загрузка игровых данных затянулась/);
 assert.match(app,/if\(startupRunning\)\{startupQueuedLive=true;return\}/);
 assert.doesNotMatch(app,/showArchivedCatalog/);
});
