import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('index.html');
const app=read('pandora-studio-app.js');
const loader=read('pandora-studio-build-comparison-loader.js');
const release=JSON.parse(read('site-version.json')).release;

test('1091 guest startup excludes comparison JS/CSS while preserving original files',()=>{
 const eager=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(eager.length,54,'A/B model remains deferred; one small Wiki-style loader is added');
 assert.ok(eager.includes('pandora-studio-build-comparison-loader.js?v='+release));
 assert.ok(!eager.some(x=>x.startsWith('pandora-studio-build-comparison.js?')));
 assert.ok(!html.includes('href="pandora-studio-build-comparison.css?'));
 assert.ok(read('pandora-studio-build-comparison.js').length>25000);
 assert.ok(read('pandora-studio-build-comparison.css').length>4000);
 assert.ok(read('pandora-studio-build-library.css').length>7000);
 assert.match(html,/href="pandora-studio-build-library\.css\?v=/);
 assert.match(read('pandora-studio-build-library.css'),/\.build-grid>\.build-card\.is-current/);
 assert.match(read('pandora-studio-build-comparison.css'),/\.build-compare-table/);
 assert.doesNotMatch(read('pandora-studio-build-comparison.css'),/\.build-card-actions/);
 assert.match(html,/'pandora-studio-build-comparison-loader\.js'/,
  'Optional comparison loader 404 must not lock guest behind startup overlay');
 assert.match(read('tests/browser-smoke.mjs'),/build-comparison-lazy-1091/);
});

test('1091 comparison loader uses exact same-origin/version pinned GET and retries only missing assets',()=>{
 for(const regex of [
  /document\.currentScript/,
  /new URL\(script\.src,document\.baseURI\)/,
  /if\(base\.origin!==location\.origin\)throw/,
  /new URL\(name\+base\.search,base\)/,
  /url\.origin!==base\.origin\|\|directory\(url\.pathname\)!==directory\(base\.pathname\)/,
  /pandora-studio-build-comparison\.js/,
  /pandora-studio-build-comparison\.css/,
  /if\(stylesheetLoaded\)return Promise\.resolve\(\)/,
  /if\(modelReady\(\)\)return Promise\.resolve\(\)/,
  /node\.async=false/,
  /Promise\.all\(\[fetchStyles\(\),fetchModel\(\)\]\)/,
  /if\(pending\)return pending/,
  /pending=null;throw error/,
  /setTimeout\(\(\)=>finish\(Error\('Build comparison module timed out'\)\),20000\)/,
 ])assert.match(loader,regex);
 assert.doesNotMatch(loader,/Bearer |Authorization|fetch\(|\/api\/admin|postMessage|eval\(/i);
});

test('1091 library remains usable while optional A/B downloads and supports stale-safe retry',()=>{
 const start=app.indexOf('function renderBuilds(root){');
 const end=app.indexOf(' // This renderer is independent from the Origin and Hero Path local helpers.',start);
 assert.ok(start>0&&end>start,'Authenticated library load path missing');
 const auth=app.slice(start,end);
 assert.match(auth,/if\(!window\.PandoraAccountUI\?\.isLoggedIn\(\)\)/);
 assert.match(auth,/const compareScope=libraryScopeId\(\)/);
 const viewStart=app.indexOf(' comparison=renderBuildComparison(comparisonSlot,syncCompareCheckboxes);',start);
 const viewEnd=app.indexOf(' if(search){',viewStart);
 assert.ok(viewStart>end&&viewEnd>viewStart,'Library compare slot boundary missing');
 const lazy=app.slice(viewStart,viewEnd);
 assert.match(lazy,/comparison=renderBuildComparison\(comparisonSlot,syncCompareCheckboxes\)/);
 assert.match(lazy,/if\(!window\.PandoraBuildComparisonLoader\?\.ready\?\.\(\)\|\|\s*!window\.PandoraHeroBookLoader\?\.ready\?\.\(\)\)/);
 assert.match(lazy,/root\.isConnected&&activeTab==='builds'/);
 assert.match(lazy,/\$\('detailPanel'\)\?\.classList\.contains\('is-open'\)/);
 assert.match(lazy,/window\.PandoraAccountUI\?\.isLoggedIn\(\)&&libraryScopeId\(\)===compareScope/);
 assert.match(lazy,/mountId===buildComparisonMountGeneration/);
 assert.match(lazy,/retry\.onclick=load/);
 assert.match(lazy,/void Promise\.all\(\[\s*ensureBuildComparisonController\(\)\.then\(loader=>loader\.ensure\(\)\)/);
 assert.match(lazy,/comparison\?\.update\(\)/);
 assert.match(lazy,/comparisonSlot\.append\(info,retry\)/);
 assert.doesNotMatch(lazy,/root\.replaceChildren|apiRequest|persist\(|reset\(|saveBuild\(/);
 const helper=app.slice(app.indexOf('function ensureBuildComparisonController(){'),start);
 assert.match(helper,/buildComparisonControllerRecovery/);
 assert.match(helper,/node\.src=original\.src/);
 assert.match(helper,/node\.dataset\.buildComparisonControllerRetry/);
 assert.match(helper,/return url\.origin===location\.origin/);
 const original=read('pandora-studio-build-comparison.js');
 assert.match(original,/root\.PandoraBuildComparison=Object\.freeze/);
 assert.match(app,/if\(!window\.PandoraBuildComparison\?\.calculatePair\)/);
 assert.match(app,/window\.PandoraBuildComparison\.calculatePair/);
 assert.match(app,/window\.PandoraBuildComparison\.compactResults/);
});

test('1091 virtual Chromium regression verifies real comparison, guest, cached reload, failure, stale navigation',()=>{
 const browser=read('tests/browser-build-comparison-lazy-1091.mjs');
 for(const regex of [
  /guestPage\.locator\('\.build-signin-gate'\)/,
  /name===js&&failFirst/,
  /retry\.waitFor\(\{state:'visible'/,
  /await page\.locator\('#dockClose'\)\.click\(\)/,
  /Optional A\/B code failure/,
  /const panel=page\.locator\('\[data-build-compare\]'\)/,
  /selectOption\(firstId\)/,
  /selectOption\(secondId\)/,
  /assert\.notEqual\(/,
  /writes\.every\(x=>x\.path==='\/api\/library'&&x\.method==='POST'\)/,
  /assert\.deepEqual\(errors,\[\]/,
 ])assert.match(browser,regex);
 assert.equal(JSON.parse(read('package.json')).pandoraRelease,release);
 assert.ok([...html.matchAll(/\?v=(\d{4}\.\d{1,2}\.\d{1,2}\.\d+)/g)]
  .every(x=>x[1]===release));
});
