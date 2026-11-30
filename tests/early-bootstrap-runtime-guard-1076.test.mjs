import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('index.html');
const begin=html.indexOf('<script>/* Bootstrap asset watchdog:');
const end=html.indexOf('</script>',begin);
assert.ok(begin>=0&&end>begin);
const inline=html.slice(begin+'<script>'.length,end);
const base='https://example.test/Pandora-Saga-Build-Studio/';
function harness(language='ru'){
 const scripts=['pandora-studio-online-gate.js','pandora-studio-app.js',
  'pandora-studio-update-manager.js','pandora-studio-editorial-defaults-client.js']
  .map(name=>({tagName:'SCRIPT',src:base+name+'?v=2026.11.30.1076'}));
 const label=()=>({ru:{textContent:''},en:{textContent:''},
  querySelector(q){return q==='[data-boot-ru]'?this.ru:
   q==='[data-boot-en]'?this.en:null}});
 const overlay={hidden:false,dataset:{state:'loading'},tagName:'DIV',
  classList:{remove(){}},setAttribute(){},focus(){}};
 const header={tagName:'HEADER',inert:false};
 const byId={startupOverlay:overlay,startupRetry:label(),
  startupTitle:label(),startupMicro:label(),startupStatus:{textContent:''}};
 let reloads=0;
 const handlers={};
 const window={addEventListener(name,fn){handlers[name]=fn},
  setTimeout(){return 1},location:{reload(){reloads++}}};
 const document={body:{children:[overlay,header,...scripts]},
  getElementById(id){return byId[id]??null},
  querySelectorAll(q){assert.equal(q,'script[src]');return scripts}};
 runInNewContext(inline,{document,window,localStorage:{
  getItem(){return language}}});
 return {overlay,header,byId,window,emit:(filename,target=window)=>
  handlers.error({filename,target}),reloads:()=>reloads};
}
test('loaded but crashing required JS immediately locks the unverified editor',()=>{
 for(const basename of ['pandora-studio-online-gate.js',
  'pandora-os-character-calculator.js','pandora-studio-app.js']){
  const h=harness();
  if(basename==='pandora-os-character-calculator.js'){
   // An error in a script not registered in the document is not a trusted
   // critical exception; ordinary asset failures are still handled.
   h.emit(base+basename);assert.equal(h.overlay.dataset.state,'loading');
   continue;
  }
  h.emit(base+basename+'?v=2026.11.30.1076');
  assert.equal(h.overlay.dataset.state,'error',basename);
  assert.equal(h.overlay.dataset.bootAssetError,'1');
  assert.equal(h.header.inert,true);
  assert.match(h.byId.startupStatus.textContent,/Ошибка выполнения кода/);
  assert.equal(h.reloads(),0);
  h.byId.startupRetry.onclick();assert.equal(h.reloads(),1);
 }
});
test('English runtime error has accurate copy and manual full reload',()=>{
 const h=harness('en');h.emit(base+'pandora-studio-online-gate.js');
 assert.match(h.byId.startupStatus.textContent,/App script failed during startup/);
 assert.equal(h.byId.startupRetry.en.textContent,'Reload page');
 h.byId.startupRetry.onclick();assert.equal(h.reloads(),1);
});
test('unrelated, unregistered, or optional script errors never block startup',()=>{
 const h=harness();
 for(const url of [
  base+'pandora-studio-update-manager.js',
  base+'pandora-studio-editorial-defaults-client.js',
  base+'optional.js',base+'pandora-studio-online-gate.js.map',
  'https://other.example/pandora-studio-online-gate.js',
  base+'pandora-studio-unregistered.js']){
  h.emit(url);assert.equal(h.overlay.dataset.state,'loading',url);
 }
});
test('runtime error must match exact registered URL, not a basename substring',()=>{
 const h=harness();
 h.emit(base+'other/pandora-studio-app.js');
 assert.equal(h.overlay.dataset.state,'loading');
 h.emit(base+'pandora-studio-app.js');
 assert.equal(h.overlay.dataset.state,'error');
});
test('once the genuine boot is complete late JavaScript errors do not re-lock the page',()=>{
 for(const state of ['error','ready']){
  const h=harness();h.overlay.dataset.state=state;
  h.emit(base+'pandora-studio-app.js');
  assert.equal(h.overlay.dataset.state,state);
  assert.equal(h.overlay.dataset.bootAssetError,undefined);
 }
 const h=harness();h.overlay.dataset.bootCompleted='1';
 h.emit(base+'pandora-studio-app.js');
 assert.equal(h.overlay.dataset.state,'loading');
});
test('failed resource loading still uses the original fail-closed error path',()=>{
 const h=harness();h.emit(null,{tagName:'SCRIPT',
  src:base+'pandora-studio-online-gate.js'});
 assert.equal(h.overlay.dataset.bootAssetError,'1');
 assert.match(h.byId.startupStatus.textContent,/Не загрузился код/);
});
test('runtime watchdog adds no archive fallback, automatic reload or D1 write',()=>{
 assert.ok(!inline.includes('fetch('));
 assert.ok(!inline.includes('localStorage.setItem'));
 assert.ok(!inline.includes('location.reload()') || inline.includes('retry.onclick'));
 assert.match(inline,/reason==='runtime'/);
 assert.match(inline,/event\?\.target===window/);
});
