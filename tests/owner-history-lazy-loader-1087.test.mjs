import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
