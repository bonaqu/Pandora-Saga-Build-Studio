import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('index.html'),app=read('pandora-studio-app.js');
const release=JSON.parse(read('site-version.json')).release;
const anchor='<script>/* Bootstrap asset watchdog:';
const start=html.indexOf(anchor),end=html.indexOf('</script>',start);
assert.ok(start>0&&end>start,'Inline watchdog missing');
const script=html.slice(start+'<script>'.length,end);
const base='https://example.test/Pandora-Saga-Build-Studio/';
function harness(language='ru'){
 const byId={};
 const translated=()=>{
  const ru={textContent:''},en={textContent:''};
  return {ru,en,querySelector(q){return q==='[data-boot-ru]'?ru:
   q==='[data-boot-en]'?en:null}};
 };
 const overlay={hidden:false,dataset:{state:'loading'},tagName:'DIV',
  classList:{remove(){}},setAttribute(name,value){this[name]=value},focus(){}};
 const header={tagName:'HEADER',inert:false},scriptTag={tagName:'SCRIPT',inert:false};
 for(const id of ['startupTitle','startupMicro','startupRetry'])
  byId[id]=translated();
 byId.startupOverlay=overlay;byId.startupStatus={textContent:''};
 const handlers={};let reloads=0;
 const window={addEventListener(name,fn){handlers[name]=fn},
  setTimeout(){return 1},location:{reload(){reloads++}}};
 const document={body:{children:[overlay,header,scriptTag]},
  getElementById(id){return byId[id]||null}};
 runInNewContext(script,{window,document,localStorage:{getItem(){return language}}});
 return {overlay,header,window,byId,send:(asset,tag='SCRIPT')=>
  handlers.error({target:{tagName:tag,src:base+asset}}),
  reloads:()=>reloads};
}
test('current bundled startup dependencies are separately versioned',()=>{
 for(const basename of ['pandora-studio-app.js','pandora-studio-online-gate.js',
  'pandora-os-character-calculator.js','pandora-studio-live-read.js']){
  assert.ok(html.includes('src="'+basename+'?v='+release+'"'));
 }
 const assetVersions=[...html.matchAll(/(?:src|href)="[^"]+\?v=([^"]+)"/g)];
 assert.ok(assetVersions.length>=60,'All mandatory eager asset tags remain versioned');
 assert.ok(assetVersions.every(match=>match[1]===release),
  'No stale runtime JS/CSS may survive the latest release');
});
test('failed required classic JS dependencies immediately block startup',()=>{
 for(const basename of [
  'pandora-studio-online-gate.js','pandora-studio-live-read.js',
  'pandora-studio-ui-locale.js','pandora-os-character-calculator.js',
  'pandora-studio-origin-model.js','pandora-studio-account-ui.js'
 ]){
  const h=harness();
  h.send(basename+'?v=2026.11.30.1075');
  assert.equal(h.overlay.dataset.state,'error',basename);
  assert.equal(h.overlay.dataset.bootAssetError,'1',basename);
  assert.equal(h.header.inert,true);
  assert.match(h.byId.startupStatus.textContent,/код приложения/);
  assert.equal(h.reloads(),0,'no automatic retry');
  h.byId.startupRetry.onclick();assert.equal(h.reloads(),1);
 }
});
test('missing main module remains a separately covered fatal startup error',()=>{
 const h=harness('en');h.send('pandora-studio-app.js?v=2026.11.30.1075');
 assert.equal(h.overlay.dataset.bootAssetError,'1');
 assert.match(h.byId.startupStatus.textContent,/App script/);
 assert.equal(h.byId.startupRetry.en.textContent,'Reload page');
});
test('optional updater and non-JavaScript resources cannot falsely block the catalog',()=>{
 const h=harness();
 for(const [name,tag] of [
  ['pandora-studio-update-manager.js?v=2026.11.30.1075','SCRIPT'],
  ['pandora-studio-editorial-defaults-client.js?v=2026.11.30.1075','SCRIPT'],
  ['unrelated.js?v=2026.11.30.1075','SCRIPT'],
  ['pandora-studio-app.js.map','SCRIPT'],
  ['pandora-studio-app.js?v=2026.11.30.1075','IMG']
 ])h.send(name,tag);
 assert.equal(h.overlay.dataset.state,'loading');
 assert.equal(h.overlay.dataset.bootAssetError,undefined);
 assert.equal(h.byId.startupRetry.onclick,undefined);
});
test('already failed or completed D1 gate is not overwritten by late asset errors',()=>{
 for(const state of ['error','ready']){
  const h=harness();h.overlay.dataset.state=state;
  h.send('pandora-studio-online-gate.js?v=2026.11.30.1075');
  assert.equal(h.overlay.dataset.state,state);
  assert.equal(h.overlay.dataset.bootAssetError,undefined);
 }
});
test('late app startup preserves full-reload Retry for a failed dependency',()=>{
 const h=harness();h.send('pandora-studio-online-gate.js?v=2026.11.30.1075');
 const begin=app.indexOf("$('startupRetry').onclick=()=>{");
 const finish=app.indexOf('};\n// Local fixture mode',begin);
 assert.ok(begin>0&&finish>begin,'Reuse the actual Retry handler');
 const button={onclick:null},source=app.slice(begin,finish+2);
 Function('$','startupOverlay','window',source)(()=>button,h.overlay,h.window);
 button.onclick();
 assert.equal(h.reloads(),1,'must not retry D1 with missing core JS');
});
test('early asset failure blocks ordinary D1 bootstrap even if app evaluates',()=>{
 assert.match(app,/if\(startupOverlay\.dataset\.bootAssetError!=='1'\)\s*void startStudio\(\{archive:localCatalogHost\}\);/);
 assert.match(app,/if\(startupOverlay\.dataset\.bootAssetError==='1'\)\{window\.location\.reload\(\);return\}/);
});
