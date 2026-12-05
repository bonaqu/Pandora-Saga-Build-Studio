import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('owner history viewer is not eagerly requested by public HTML',()=>{
 const html=read('index.html');
 const release=JSON.parse(read('site-version.json')).release;
 assert.ok(html.includes('pandora-studio-owner-history-loader.js?v='+release));
 assert.doesNotMatch(html,/<script[^>]+src="pandora-studio-owner-change-review\.js/);
 assert.equal((html.match(/<script\b[^>]+src=/g)||[]).length,54,
  'Replace exactly one owner JS dependency with one small loader');
 for(const optional of ['pandora-studio-honor-view-loader.js',
  'pandora-studio-owner-history-loader.js'])
  assert.match(html,new RegExp("'"+optional.replaceAll('.','\\.')+"'"),
   'Optional entry points must not trigger the critical D1 bootstrap watchdog');
});

test('owner history loader has same-origin release pin, success cache and retry',()=>{
 const s=read('pandora-studio-owner-history-loader.js');
 for(const regex of [/document\.currentScript/,/new URL\(self\.src,document\.baseURI\)/,
  /if\(base\.origin!==location\.origin\)throw/,
  /new URL\(file\+base\.search,base\)/,
  /if\(moduleURL\.origin!==base\.origin/,
  /element\.async=false/,/element\.dataset\.ownerHistoryLazy/,
  /element\.onerror=\(\)=>finish/,
  /setTimeout\(\(\)=>finish\(Error\('Owner history module timed out'\)\),20000\)/,
  /if\(pending\)return pending/,/pending=null;throw error/,
  /root\.PandoraStudioOwnerHistoryLoader=Object\.freeze/])
  assert.match(s,regex);
 assert.doesNotMatch(s,/Authorization|Bearer |fetch\(|POST|\/api\/admin/);
 const owned=read('pandora-studio-owner-change-review.js');
 assert.match(owned,/root\.PandoraOwnerChangeReview=Object\.freeze\(\{inspect\}\)/);
});

test('owner history requires authenticated editing before and after the network',()=>{
 const app=read('pandora-studio-app.js');
 const start=app.indexOf('async function showOverrideManager(event){');
 const end=app.indexOf('\nfunction allowedArtwork(',start);
 assert.ok(start>0&&end>start,'Owner change manager boundary missing');
 const code=app.slice(start,end);
 assert.match(code,/ownerHistoryOpening\|\|!adminEditing\|\|!adminToken/);
 assert.match(code,/const tokenAtClick=adminToken/);
 assert.match(code,/button\?\.setAttribute\('aria-busy','true'\)/);
 assert.match(code,/await loader\.ensure\(\)/);
 assert.match(code,/finally\{[\s\S]*?ownerHistoryOpening=false/);
 assert.match(code,/adminToken!==tokenAtClick/);
 assert.equal((code.match(/ownerCanStartAdminOperation\(\)/g)||[]).length,3,
  'Privilege guard before download, after download, and before D1 reset must all remain');
 assert.ok(code.indexOf('await loader.ensure()')<
  code.indexOf('adminToken!==tokenAtClick'));
 assert.match(code,/window\.PandoraOwnerChangeReview\.inspect/);
 assert.match(code,/All manual edits/);
});

test('source-only preview and browser verification remain strict',()=>{
 const browser=read('tests/browser-owner-history-lazy-1087.mjs');
 assert.match(browser,/assert\.equal\(observed\.length,0/);
 assert.match(browser,/assert\.equal\(observed\.length,2/);
 assert.match(browser,/assert\.deepEqual\(writes,\[\]/);
 const legacy=read('tests/browser-owner-history-652.mjs');
 assert.match(legacy,/PandoraStudioOwnerHistoryLoader\.ensure\(\)/);
 assert.match(read('tests/browser-smoke.mjs'),/owner-history-lazy-1087/);
});

const bookRecord='guideedit.book.ui.label.book-configured-enhancements-5a885897';
function openingFixture(overrides,bookEnsure=()=>Promise.resolve()){
 const app=read('pandora-studio-app.js');
 const start=app.indexOf('let ownerHistoryOpening=false;');
 const end=app.indexOf(' const tr=(ru,en)=>lang===\'en\'?en:ru;',start);
 assert.ok(start>=0&&end>start,'Actual owner history loading boundary is required');
 let historyRequests=0,bookRequests=0,renders=0;
 const messages=[];
 const scope={adminEditing:true,adminToken:'verified-owner',override:overrides,
  lang:'ru',ownerCanStartAdminOperation:()=>true,
  showStudioToast:message=>messages.push(message),console:{warn(){}}};
 scope.window={
  PandoraStudioOwnerHistoryLoader:{ensure:async()=>{historyRequests++}},
  PandoraHeroBookLoader:{ensure:()=>{bookRequests++;return bookEnsure()}},
  renderReady:()=>{renders++}
 };
 // Execute the real permission/download/error/continuation path. Rendering
 // beyond this boundary is covered by the real Chromium history scenario.
 runInNewContext(app.slice(start,end)+' window.renderReady();\n}\n'+
  'globalThis.open=showOverrideManager;',scope);
 return {scope,messages,open:()=>scope.open(),
  counts:()=>({historyRequests,bookRequests,renders})};
}

test('1093 history without authored Book captions does not request the optional Book',async()=>{
 const f=openingFixture({
  'guideedit.book.ui.label.wiki':JSON.stringify({ru:'Каталог'}),
  'guideedit.book.chapter.summary':JSON.stringify({ru:'Итоги QA'})
 });
 await f.open();
 assert.deepEqual(f.counts(),{historyRequests:1,bookRequests:0,renders:1});
 assert.deepEqual(f.messages,[]);
});

test('1093 Book history waits for shared defaults and rechecks the owner after loading',async()=>{
 let release,started;
 const held=new Promise(resolve=>{release=resolve});
 const reachedBook=new Promise(resolve=>{started=resolve});
 const f=openingFixture({[bookRecord]:JSON.stringify({ru:'Усиления QA'})},()=>{
  started();return held;
 });
 const first=f.open();
 await reachedBook;
 assert.deepEqual(f.counts(),{historyRequests:1,bookRequests:1,renders:0});
 await f.open();
 assert.deepEqual(f.counts(),{historyRequests:1,bookRequests:1,renders:0},
  'Repeated clicks cannot open a partial history or duplicate its pending work');
 f.scope.adminToken='different-owner';
 release();await first;
 assert.deepEqual(f.counts(),{historyRequests:1,bookRequests:1,renders:0},
  'A changed owner session cannot open history after Book completion');
 assert.deepEqual(f.messages,[]);
});

test('1093 failed Book defaults keep history closed and allow an explicit retry',async()=>{
 let fail=true;
 const f=openingFixture({[bookRecord]:JSON.stringify({ru:'Усиления QA'})},()=>
  fail?Promise.reject(Error('Fixture Book unavailable')):Promise.resolve());
 await f.open();
 assert.deepEqual(f.counts(),{historyRequests:1,bookRequests:1,renders:0});
 assert.deepEqual(f.messages,['Не удалось загрузить историю правок. Повтори действие.']);
 fail=false;await f.open();
 assert.deepEqual(f.counts(),{historyRequests:2,bookRequests:2,renders:1});
});
