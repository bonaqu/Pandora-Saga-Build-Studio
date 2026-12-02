import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('index.html');
const app=read('pandora-studio-app.js');
const loader=read('pandora-studio-hero-book-loader.js');
const release=JSON.parse(read('site-version.json')).release;

test('1093 guest bootstrap replaces only the eager 182KB Hero Book module',()=>{
 const scriptTags=[...html.matchAll(/<script\b[^>]*src="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(scriptTags.filter(src=>src.startsWith('pandora-studio-hero-book-loader.js?')).length,1);
 assert.equal(scriptTags.filter(src=>src.startsWith('pandora-studio-hero-book.js?')).length,0);
 assert.ok(scriptTags.includes('pandora-studio-hero-book-loader.js?v='+release));
 assert.ok(read('pandora-studio-hero-book.js').length>180000);
 assert.ok(loader.length<3000,'Loader must be much smaller than the deferred Book module');
 assert.ok(html.includes('pandora-studio-hero-book-loader.js?v='+release));
 assert.match(read('tests/browser-smoke.mjs'),/hero-book-lazy-1093/);
});

test('1093 loader pins origin, directory and release and validates both Book APIs',()=>{
 for(const regex of [
  /document\.currentScript/,
  /if\(base\.origin!==location\.origin\)throw/,
  /new URL\('pandora-studio-hero-book\.js'\+base\.search,base\)/,
  /directory\(target\.pathname\)!==directory\(base\.pathname\)/,
  /root\.PandoraStageAttributes\?\.render/,
  /root\.PandoraStageAttributes\?\.summaryRows/,
  /Array\.isArray\(root\.PandoraStageAttributes\?\.bookPages\)/,
  /let pending=null/,
  /if\(pending\)return pending/,
  /element\.dataset\.heroBookLazy=''/,
  /element\.onerror=\(\)=>finish\(Error/,
  /if\(error\)\{element\.remove\(\);reject\(error\)\}/,
  /setTimeout\(\(\)=>finish\(Error\('Hero Book module timed out'\)\),20000/
 ])assert.match(loader,regex);
 assert.doesNotMatch(loader,/Bearer|Authorization|fetch\(|\/api\/admin|postMessage|eval\(/i);
 assert.equal(JSON.parse(read('package.json')).pandoraRelease,release);
});

test('1093 portrait uses exact pending loader and keeps stale or closed Book hidden',()=>{
 const begin=app.indexOf('let heroBookLoadGeneration=0;'),
  end=app.indexOf('function renderStagePicker(',begin);
 assert.ok(begin>=0&&end>begin);
 const section=app.slice(begin,end);
 for(const regex of [
  /if\(!show\)\{heroBookLoadGeneration\+\+;return;\}/,
  /if\(!window\.PandoraHeroBookLoader\?\.ready\?\.\(\)\)/,
  /generation===heroBookLoadGeneration/,
  /Boolean\(stageAttributesPage\)&&!stageSlotPickerOpen&&root\.isConnected/,
  /window\.PandoraHeroBookLoader/,
  /if\(!loader\?\.ensure\)throw/,
  /renderStageAttributes\(\)/,
  /retry\.onclick=\(\)=>/,
  /root\.replaceChildren\(message,retry\)/
 ])assert.match(section,regex);
 assert.match(section,/root\.hidden=!show/);
 assert.match(section,/window\.PandoraStageAttributes\.render\(/);
});

test('1093 signed-in A/B requires same lazy Book summary, not guest preload',()=>{
 assert.match(app,/if\(!window\.PandoraBuildComparisonLoader\?\.ready\?\.\(\)\|\|\s*!window\.PandoraHeroBookLoader\?\.ready\?\.\(\)\)/);
 assert.match(app,/Promise\.all\(\[\s*ensureBuildComparisonController\(\)\.then\(loader=>loader\.ensure\(\)\)/);
 assert.match(app,/const heroBook=window\.PandoraHeroBookLoader/);
 assert.match(app,/if\(!window\.PandoraStageAttributes\?\.summaryRows\)/);
 assert.match(app,/window\.PandoraStageAttributes\.summaryRows\(calcA\)/);
 assert.match(app,/window\.PandoraStageAttributes\.summaryRows\(calcB\)/);
 assert.match(app,/root\.append\(toolbar,choice,cloudStatusRow\)/);
 assert.match(app,/const active=\(\)=>mountId===buildComparisonMountGeneration/);
});

test('1093 Chromium covers guest no-load, Book 404/retry and cached A/B',()=>{
 const browser=read('tests/browser-hero-book-lazy-1093.mjs');
 const compare=read('tests/browser-build-comparison-lazy-1091.mjs');
 for(const regex of [
  /observed\.length,0/,
  /window\.PandoraHeroBookLoader\?\.ready\(\)/,
  /locator\('#hero'\)\.click\(\)/,
  /retry\.waitFor\(\{state:'visible'/,
  /observed\.length,2/,
  /stage-book-page/,
  /assert\.deepEqual\(writes,\[\]\)/
 ])assert.match(browser,regex);
 for(const regex of [
  /const bookJs='pandora-studio-hero-book\.js'/,
  /observed\.filter\(x=>x\.name===bookJs\)\.length,1/,
  /window\.PandoraHeroBookLoader\?\.ready\(\)/,
  /data-compare-a="stat\.hp"/
 ])assert.match(compare,regex);
});
