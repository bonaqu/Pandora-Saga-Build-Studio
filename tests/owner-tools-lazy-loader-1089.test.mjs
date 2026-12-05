import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('only two owner JS modules leave the guest startup critical path',()=>{
 const html=read('index.html');
 const optional=['pandora-studio-owner-bilingual.js',
  'pandora-studio-progression-owner-editor.js'];
 for(const file of optional){
  assert.doesNotMatch(html,new RegExp('<script[^>]+src="'+file.replaceAll('.','\\.')+'\\?'),
   'Guest HTML cannot request owner-only JS '+file);
  assert.ok(read(file).length>3000,'The original owner module must remain intact');
 }
 const release=JSON.parse(read('site-version.json')).release;
 assert.match(html,new RegExp('src="pandora-studio-owner-tools-loader\\.js\\?v='+
  release.replaceAll('.','\\.')+'"'));
 assert.match(html,/'pandora-studio-owner-tools-loader\.js'/,
  'Optional controller must never block guest startup');
 assert.equal((html.match(/<script\b[^>]+src=/g)||[]).length,53);
});

test('owner JS modules remain version-keyed same-origin with per-module retries',()=>{
 const loader=read('pandora-studio-owner-tools-loader.js');
 for(const regex of [/document\.currentScript/,
  /new URL\(self\.src,document\.baseURI\)/,
  /if\(base\.origin!==location\.origin\)throw/,
  /pandora-studio-owner-bilingual\.js/,
  /pandora-studio-progression-owner-editor\.js/,
  /new URL\(file\+base\.search,base\)/,
  /url\.origin!==base\.origin\|\|directory\(url\.pathname\)!==directory\(base\.pathname\)/,
  /element\.async=false/,
  /element\.dataset\.ownerToolLazy=kind/,
  /element\.onerror=\(\)=>finish/,
  /setTimeout\(\(\)=>finish\(Error\('Owner tool timed out: '\+kind\)\),20000\)/,
  /if\(pending\.has\(kind\)\)return pending\.get\(kind\)/,
  /pending\.delete\(kind\);throw error/,
  /ensureBilingual:\(\)=>ensure\('bilingual'\)/,
  /ensureProgression:\(\)=>ensure\('progression'\)/])
  assert.match(loader,regex);
 assert.doesNotMatch(loader,/Bearer |Authorization|fetch\(|\/api\/admin|CLOUDFLARE_API_TOKEN/);
});

test('login never grants privileged edit mode before verified CSS + bilingual module',()=>{
 const app=read('pandora-studio-app.js');
 const login=app.slice(app.indexOf("const user=h('input',{value:'administrator'"),
  app.indexOf('function updateAdminHint()'));
 assert.ok(login.length>900,'Owner login boundaries must remain inspectable');
 assert.match(login,/const data=await apiRequest\(setup\.value\?'\/api\/admin\/setup':'\/api\/admin\/login'/);
 assert.match(login,/const ownerStyles=window\.PandoraStudioOwnerStyles/);
 assert.match(login,/const ownerTools=window\.PandoraStudioOwnerToolsLoader/);
 assert.match(login,/await Promise\.all\(\[ownerStyles\.ensure\(\),ownerTools\.ensureBilingual\(\)\]\)/);
 assert.ok(login.indexOf('await Promise.all(')<login.indexOf('adminToken=data.token'),
  'Owner token may only activate after both styles and bilingual UI are loaded');
 assert.match(login,/if\(go\.disabled\)return/);
 assert.match(login,/finally\{go\.disabled=false\}/);
});

test('progression fetch retains D1 capability gate and rechecks session after loading',()=>{
 const app=read('pandora-studio-app.js');
 const start=app.indexOf('async function showOwnerLevelProgression(){');
 const end=app.indexOf('\nasync function showCatalogImport(',start);
 assert.ok(start>0&&end>start,'Progression owner handler boundaries must remain available');
 const handler=app.slice(start,end);
 assert.match(handler,/ownerProgressionOpening\|\|!adminToken\|\|!adminEditing/);
 assert.match(handler,/const tokenAtOpen=adminToken/);
 assert.match(handler,/apiRequest\('\/api\/runtime-capabilities'/);
 assert.match(handler,/capability\.ownerProgressionD1!==true/);
 assert.match(handler,/const loader=window\.PandoraStudioOwnerToolsLoader/);
 assert.match(handler,/editor=await loader\.ensureProgression\(\)/);
 assert.ok(handler.indexOf('capability.ownerProgressionD1!==true')<
  handler.indexOf('await loader.ensureProgression()'));
 assert.ok(handler.indexOf('await loader.ensureProgression()')<
  handler.indexOf("editor.open({"));
 assert.equal((handler.match(/adminToken!==tokenAtOpen/g)||[]).length,2,
  'Owner token must be compared both after D1 capability and after module download');
 assert.match(handler,/adminToken===tokenAtOpen/,
  'A stale failed download cannot show an owner-only error for a different session');
 assert.match(handler,/readRaw:\(\)=>override\[key\]\?\?null/);
 assert.match(handler,/write:async value=>\{await apiRequest\('\/api\/admin\/override'/);
 assert.match(handler,/reset:async\(\)=>\{await apiRequest\('\/api\/admin\/reset'/);
 assert.match(handler,/const fresh=await apiRequest\('\/api\/overrides'/);
 assert.match(handler,/if\(confirmed!==expected\)/);
 assert.match(handler,/await refreshOwnerCatalog\(\)/);
});

test('real Chromium exercises public guest, login, progression 404/retry and no writes',()=>{
 const js=read('tests/browser-owner-tools-lazy-1089.mjs');
 assert.match(read('tests/browser-smoke.mjs'),/owner-tools-lazy-1089/);
 for(const regex of [/assert\.equal\(observed\.length,0/,
  /assert\.deepEqual\(observed\.map\(x=>x\.file\),\[bilingual\]/,
  /firstProgressionFailure/,
  /await page\.locator\('\.ps-level-editor'\)\.waitFor/,
  /assert\.equal\(observed\.length,3/,
  /assert\.deepEqual\(writes,\[\]/,
  /assert\.deepEqual\(errors,\[\]/])
  assert.match(js,regex);
});

test('guest draft smoke must use the exact Worker GET library record envelope',()=>{
 const testSource=read('tests/browser-guest-draft-continuity.mjs');
 const server=read('worker/index.js');
 // Real GET rows are {id, deleted:false, entry}; sending bare entries
 // misclassifies them as unavailable and can delete/rename saved local work.
 assert.match(server,/function mapPrivateBuildRow\(row\)/);
 assert.match(server,/\{id:row\.build_id,deleted:false,entry\}/);
 assert.match(server,/const records=\(rows\.results\|\|\[\]\)\.map\(mapPrivateBuildRow\)/);
 assert.match(testSource,/const records=\[\.\.\.savedRecords\.values\(\)\]\.map\(entry=>\(\{/);
 assert.match(testSource,/id:entry\.id,deleted:false,entry/);
 assert.match(testSource,/return send\(method==='GET'\?\{records\}:\{ok:true\}\)/);
 assert.doesNotMatch(testSource,/records:\[\.\.\.savedRecords\.values\(\)\]/);
});
