import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
const version='0.'+release.split('.').at(-1)+'.0';
const prefix='<script>/* Bootstrap asset watchdog:';
const start=html.indexOf(prefix);
const finish=html.indexOf('</script>',start);
assert.ok(start>0&&finish>start,'Inline watchdog must exist');
const script=html.slice(start+'<script>'.length,finish);
function harness({language='ru',storageError=false}={}){
 const byId={},timers=[],listeners={};
 let reloads=0,focusCalls=0,requests=0;
 function copyNode(){
  const ru={textContent:''},en={textContent:''};
  return {ru,en,querySelector(selector){
   return selector==='[data-boot-ru]'?ru:selector==='[data-boot-en]'?en:null;
  }};
 }
 const overlay={hidden:false,dataset:{state:'loading',language:'ru'},
  classList:{remove(name){if(name==='is-finished')this.removed=true}},
  setAttribute(name,value){this[name]=value},
  focus(){focusCalls++}};
 const retry=Object.assign(copyNode(),{onclick:null});
 byId.startupOverlay=overlay;byId.startupRetry=retry;
 byId.startupTitle=copyNode();byId.startupMicro=copyNode();
 byId.startupStatus={textContent:''};
 const localStorage={getItem(){if(storageError)throw Error('Storage disabled');return language}};
 const window={
  location:{reload(){reloads++}},
  addEventListener(type,fn){listeners[type]=fn},
  setTimeout(fn,delay){timers.push({fn,delay});return timers.length}
 };
 const background={tagName:'HEADER',inert:false};
 const prelocked={tagName:'MAIN',inert:true};
 const scriptTag={tagName:'SCRIPT',inert:false};
 const document={body:{children:[overlay,background,prelocked,scriptTag]},
  getElementById(id){requests++;return byId[id]||null}};
 runInNewContext(script,{document,window,localStorage},{timeout:2000});
 return {overlay,retry,timers,listeners,byId,window,background,prelocked,scriptTag,
  reloadCount:()=>reloads,focusCount:()=>focusCalls,requestCount:()=>requests};
}
test('early HTML keeps unverified background inert and hands the original state to the app',()=>{
 const h=harness();
 assert.equal(h.background.inert,true);
 assert.equal(h.prelocked.inert,true);
 assert.equal(h.scriptTag.inert,false,'the required external JS must still load');
 const handoff=h.window.__psPrebootInert;
 assert.equal(typeof handoff?.before?.get,'function');
 assert.equal(handoff.before.get(h.background),false);
 assert.equal(handoff.before.get(h.prelocked),true);
 const app=readFileSync(new URL('../pandora-studio-app.js',import.meta.url),'utf8');
 assert.match(app,/const prebootInert=window\.__psPrebootInert;/);
 assert.match(app,/prebootInert\?\.disconnect\?\.\(\);/);
 assert.match(app,/const startupInertBefore=prebootInert\?\.before instanceof Map/);
 assert.match(app,/delete window\.__psPrebootInert;/);
 // On successful D1 startup, the adopted map returns each element's
 // original keyboard/accessibility behavior rather than unlocking all.
 for(const [element,wasInert] of handoff.before)element.inert=wasInert;
 assert.equal(h.background.inert,false);
 assert.equal(h.prelocked.inert,true);
});

test('inline safeguard precedes the external app module and preserves versions',()=>{
 assert.ok(start<html.indexOf('src="pandora-studio-app.js?v='+release+'"'));
 assert.match(html,/data-state="loading"/);
 const assetVersions=[...html.matchAll(/(?:src|href)="[^"]+\?v=([^"]+)"/g)];
 assert.ok(assetVersions.length>=60);
 assert.ok(assetVersions.every(match=>match[1]===release));
 assert.equal(html.split('Version: '+version).length-1,2);
});
test('a failed primary JS asset immediately offers a manual retry, no automatic navigation',()=>{
 const h=harness();
 assert.equal(h.timers.length,1);assert.equal(h.timers[0].delay,120000);
 h.listeners.error({target:{tagName:'SCRIPT',src:'https://example.test/pandora-studio-app.js?v=2026.11.30.1074'}});
 assert.equal(h.overlay.dataset.state,'error');
 assert.match(h.byId.startupStatus.textContent,/код приложения/);
 assert.equal(h.byId.startupRetry.ru.textContent,'Обновить страницу');
 assert.equal(h.focusCount(),1);
 assert.equal(h.reloadCount(),0,'Never auto-reload or loop');
 h.retry.onclick();assert.equal(h.reloadCount(),1);
});
test('last-resort deadline shows a fail-closed error when app never starts',()=>{
 const h=harness();
 h.timers[0].fn();
 assert.equal(h.overlay.dataset.state,'error');
 assert.match(h.byId.startupStatus.textContent,/затянулась/);
 assert.match(h.byId.startupMicro.ru.textContent,/Игровые данные не открыты/);
 assert.equal(h.reloadCount(),0);
});
test('successful or already failed D1 bootstrap is not overwritten by fallback',()=>{
 for(const [hidden,state,completed] of [
  [true,'loading',false],[false,'error',false],[false,'ready',false],
  [false,'loading',true]
 ]){
  const h=harness();h.overlay.hidden=hidden;h.overlay.dataset.state=state;
  if(completed)h.overlay.dataset.bootCompleted='1';
  h.timers[0].fn();
  h.listeners.error({target:{tagName:'SCRIPT',src:'https://example.test/pandora-studio-app.js'}});
  assert.equal(h.overlay.dataset.state,state);
  assert.equal(h.retry.onclick,null);
 }
});
test('application marks the first verified startup complete for future language loads',()=>{
 const app=readFileSync(new URL('../pandora-studio-app.js',import.meta.url),'utf8');
 assert.match(app,/function startupDone\(\)\{[\s\S]*?startupOverlay\.dataset\.bootCompleted='1'/);
});
test('live app Retry handler is never replaced by the early backup listener',()=>{
 const h=harness();let reconnects=0;
 h.retry.onclick=()=>{reconnects++};
 h.timers[0].fn();h.retry.onclick();
 assert.equal(reconnects,1);assert.equal(h.reloadCount(),0);
});
test('broken localStorage cannot disable the English/Russian safety fallback',()=>{
 for(const language of ['ru','en']){
  const h=harness({language,storageError:language==='ru'});
  h.listeners.error({target:{tagName:'SCRIPT',src:'https://example.test/pandora-studio-app.js'}});
  assert.equal(h.overlay.dataset.state,'error');
  assert.equal(h.byId.startupRetry[language].textContent,
   language==='en'?'Reload page':'Обновить страницу');
  assert.equal(h.reloadCount(),0);
 }
});
test('unrelated resource failures never interrupt a still-working bootstrap',()=>{
 const h=harness();
 for(const target of [
  {tagName:'IMG',src:'https://example.test/pandora-studio-app.js'},
  {tagName:'SCRIPT',src:'https://example.test/optional.js'},
  {tagName:'SCRIPT',src:'https://example.test/pandora-studio-app.js.map'}
 ])h.listeners.error({target});
 assert.equal(h.overlay.dataset.state,'loading');
 assert.equal(h.retry.onclick,null);
});
