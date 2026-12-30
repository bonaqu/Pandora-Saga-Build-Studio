import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

const html=read('index.html'),
 app=read('pandora-studio-app.js'),
 loader=read('pandora-studio-wiki-styles-loader.js');
const release=JSON.parse(read('site-version.json')).release;

test('1092: Wiki/Honor CSS leave initial HTML; normal editor styling remains',()=>{
 const eager=[...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)]
  .map(x=>x[1]);
 assert.ok(eager.includes('pandora-studio-theme.css?v='+release));
 assert.ok(eager.includes('pandora-studio-hero-book-additions.css?v='+release));
 assert.ok(eager.includes('pandora-studio-build-library.css?v='+release));
 assert.ok(!eager.some(x=>x.startsWith('pandora-studio-wiki-polish.css?')));
 assert.ok(!eager.some(x=>x.startsWith('pandora-studio-honor.css?')));
 assert.ok(read('pandora-studio-wiki-polish.css').length>25000);
 assert.ok(read('pandora-studio-honor.css').length>15000);
 assert.ok(html.includes('pandora-studio-wiki-styles-loader.js?v='+release));
 assert.match(read('tests/browser-smoke.mjs'),/wiki-styles-lazy-1092/);
});

test('1092: CSS loader pins both styles to original source origin, directory and release',()=>{
 for(const regex of [
  /document\.currentScript/,
  /if\(base\.origin!==location\.origin\)throw/,
  /new URL\(name\+base\.search,base\)/,
  /directory\(url\.pathname\)!==directory\(base\.pathname\)/,
  /'pandora-studio-wiki-polish\.css'/,
  /'pandora-studio-honor\.css'/,
  /if\(pending\.has\(name\)\)return pending\.get\(name\)/,
  /link\.dataset\.wikiStyleLazy=name/,
  /link\.onload=\(\)=>finish\(\)/,
  /link\.onerror=\(\)=>finish\(Error/,
  /if\(error\)\{link\.remove\(\);reject\(error\)\}/,
  /setTimeout\(\(\)=>finish\(Error\('Wiki style timed out:/,
  /return Promise\.all\(needed\.map\(load\)\)/,
  /const needed=honor\?assets:assets\.slice\(0,1\)/,
 ])assert.match(loader,regex);
 assert.doesNotMatch(loader,/Bearer|Authorization|fetch\(|\/api\/admin|postMessage|eval\(/i);
 assert.equal(JSON.parse(read('package.json')).pandoraRelease,release);
});

test('1092: current mounted Wiki gate keeps old/source D1 integrity and safe retry',()=>{
 const begin=app.indexOf('let wikiStyleViewGeneration=0;'),
  end=app.indexOf('let catalogArchived=false;',begin);
 assert.ok(begin>0&&end>begin);
 const section=app.slice(begin,end);
 for(const regex of [
  /const wikiStyleGeneration=\+\+wikiStyleViewGeneration/,
  /if\(activeTab!=='wiki'\)\{contents\[activeTab\]\(content\);return;\}/,
  /return styles\.ensure\(\{honor:!wikiHomeOpen&&wikiSelection\.type==='honor'\}\)/,
  /const sourcePending=\(wikiHomeOpen\|\|wikiSelection\.type!=='honor'\)&&!wikiIndex\?/,
  /if\(!isCurrent\(\)\)return/,
  /wikiStyleGeneration===wikiStyleViewGeneration/,
  /const isCurrent=\(\)=>wikiStyleGeneration===wikiStyleViewGeneration&&\s*activeTab==='wiki'&&content\.isConnected/,
  /content\.replaceChildren\(note,retry\)/,
  /retry\.onclick=\(\)=>/,
  /renderWikiWithSource\(content,source\.ok\?null:source\.error,honorRequest\)/,
 ])assert.match(section,regex);
 assert.match(section,/loadWiki\(\)\.then\(index=>\(\{ok:true,index\}\),error=>\(\{ok:false,error\}\)\)/,
  'Parallel D1 load must preserve rejection until the mounted Wiki can display Retry');
 assert.match(app,/function renderWiki\(root\)\{/);
 assert.match(app,/function renderWikiWithSource\(root,initialSourceError=null,initialHonor=null\)/);
 assert.match(app,/if\(initialSourceError\)showWikiLoadError\(initialSourceError\)/);
 assert.match(app,/else void drawWhenCurrent\(\)\.catch\(showWikiLoadError\)/);
 assert.match(app,/if\(activeTab==='wiki'\)wikiStyleViewGeneration\+\+;/,
  'Closing the Wiki dock must invalidate pending CSS callbacks');
 assert.doesNotMatch(section,/apiRequest|persist\(|\bD1\b.*(?:write|post)|adminToken/);
 assert.match(app,/expectedSnapshot:activeCatalogSnapshot/);
 assert.match(app,/expectedOverrides:override/);
 assert.match(app,/window\.PandoraWikiCatalog\.load\(/);
});

test('1092: Chromium regression verifies first request, Honor, 404 recovery and stale dock',()=>{
 const browser=read('tests/browser-wiki-styles-lazy-1092.mjs');
 for(const regex of [
  /observed\.length,0/,
  /\[data-wiki-chapter="honor"\]/,
  /observed\.filter\(x=>x\.name===common\)\.length,1/,
  /observed\.filter\(x=>x\.name===honor\)\.length,1/,
  /retry\.waitFor\(\{state:'visible'/,
  /failOnce/,
  /polishAttempts,2/,
  /latePage\.locator\('#dockClose'\)\.click\(\)/,
  /assert\.deepEqual\(errors,\[\]\)/,
 ])assert.match(browser,regex);
});
