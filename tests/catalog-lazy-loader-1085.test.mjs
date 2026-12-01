import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

const html=read('index.html');
const app=read('pandora-studio-app.js');
const loader=read('pandora-studio-catalog-admin-loader.js');
const owned=[
 'pandora-os-catalog-import.js','pandora-os-catalog-diff.js',
 'pandora-os-catalog-review.js','pandora-os-catalog-human-review.js',
 'pandora-studio-catalog-safety.js','pandora-os-catalog-workbench.js'
];
const exports=[
 'PandoraCatalogImport','PandoraCatalogDiff','PandoraOSCatalogReview',
 'PandoraCatalogHumanReview','PandoraCatalogSafety','PandoraOSCatalogWorkbench'
];

test('1085: guest bootstrap contains no heavy catalog audit JS or CSS',()=>{
 const eager=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(eager.length,54,'Optional owner style controller adds one small guest script without owner CSS');
 for(const name of owned)assert.ok(!eager.some(x=>x.startsWith(name+'?')),
  'Owner-only script cannot be eager: '+name);
 const activeRelease=JSON.parse(read('site-version.json')).release;
 assert.ok(eager.includes('pandora-studio-catalog-admin-loader.js?v='+activeRelease));
 assert.ok(!html.includes('href="pandora-os-catalog-workbench.css?'),
  'Owner-only stylesheet must not delay guest rendering');
 assert.match(html,/\['pandora-studio-update-manager\.js',[\s\S]*?'pandora-studio-catalog-admin-loader\.js',[\s\S]*?'pandora-studio-owner-history-loader\.js',[\s\S]*?'pandora-studio-honor-view-loader\.js'\]/,
  'Optional admin loader must be exempt from critical bootstrap watchdog');
 const wikiCss=read('pandora-studio-wiki-polish.css');
 const ownerCss=read('pandora-os-catalog-workbench.css');
 for(const selector of ['.wiki-speed-tools','.wiki-speed-check','.wiki-speed-result',
  '.wiki-description .wiki-link']){
  assert.ok(wikiCss.includes(selector),'Shared Wiki style must remain eager: '+selector);
  assert.ok(!ownerCss.includes(selector),
   'Lazy owner stylesheet must not hide a public Wiki style: '+selector);
 }
 const order=['pandora-studio-equipment-rules.js','pandora-studio-catalog-admin-loader.js',
  'pandora-studio-progression-owner-editor.js'];
 const offset=order.map(name=>html.indexOf('<script defer src="'+name));
 assert.ok(offset.every(x=>x>=0));
 assert.ok(offset[0]<offset[1]&&offset[1]<offset[2]);
});

test('1085: admin loader pins six own-origin files and active release cache key',()=>{
 for(const file of owned)assert.ok(loader.includes("'"+file+"'"),file);
 for(const symbol of exports)assert.ok(loader.includes("'"+symbol+"'"),symbol);
 assert.match(loader,/const self=document\.currentScript/);
 assert.match(loader,/const loaderURL=new URL\(self\.src,document\.baseURI\)/);
 assert.match(loader,/if\(loaderURL\.origin!==location\.origin\)throw Error/);
 assert.match(loader,/new URL\(name\+loaderURL\.search,loaderURL\)/);
 assert.match(loader,/element\.async=false/);
 assert.match(loader,/await downloadStyle\(\)/);
 assert.match(loader,/for\(const \[file,symbol\] of files\)/);
 assert.match(loader,/await download\(file\)/);
 assert.match(loader,/if\(pending\)return pending/);
 assert.match(loader,/pending=null;/);
 assert.match(loader,/element\.dataset\.ownerCatalogLazyStyle=''/);
 assert.match(loader,/return root\.PandoraOSCatalogWorkbench/);
});

test('1085: source-only tools are referenced by app only after live owner verification',()=>{
 const start=app.indexOf('async function showCatalogImport(event){');
 const end=app.indexOf('\nfunction syncLocaleControls()',start);
 assert.ok(start>=0&&end>start,'Authorized owner catalog entry point missing');
 const fn=app.slice(start,end);
 assert.match(fn,/if\(!adminToken\|\|!ownerCanStartAdminOperation\(\)\)return/);
 assert.equal((fn.match(/if\(!adminToken\|\|!ownerCanStartAdminOperation\(\)\)return/g)||[]).length,2,
  'Auth must be checked before and again after any async module fetch');
 assert.match(fn,/await window\.PandoraStudioCatalogAdminLoader\?\.ensure\?\.\(\)/);
 assert.match(fn,/button\.setAttribute\('aria-busy','true'\)/);
 assert.match(fn,/button\.removeAttribute\('aria-busy'\)/);
 assert.match(fn,/return workbench\.open\(\{/);
 assert.doesNotMatch(fn,/window\.PandoraOSCatalogWorkbench/);
 const scripts=[...html.matchAll(/<script[^>]+src="([^"]+\.js)\?v=/g)]
  .map(x=>x[1]);
 const beforeApp=scripts.filter(x=>x!=='pandora-studio-app.js'&&
  x!=='pandora-studio-catalog-admin-loader.js');
 for(const file of beforeApp){
  const source=read(file);
  for(const name of exports){
   assert.ok(!source.includes(name),'Unexpected eager dependency '+file+' -> '+name);
  }
 }
 assert.match(read('tests/browser-smoke.mjs'),/owner-catalog-lazy-1085/);
 assert.match(read('tests/browser-owner-catalog-lazy-1085.mjs'),/assert\.equal\(writes\.length,0\)|assert\.deepEqual\(writes,\[\]/);
});

test('1085: no asset cache release mismatch or accidental admin rights bypass',()=>{
 const version=JSON.parse(read('site-version.json')).release;
 assert.match(version,/^\d{4}\.\d{2}\.\d{2}\.\d{4}$/,
  'Published release must use a complete, stable asset cache key');
 assert.equal(JSON.parse(read('package.json')).pandoraRelease,version);
 const resources=[...html.matchAll(/\?v=(\d{4}\.\d{1,2}\.\d{1,2}\.\d+)/g)];
 assert.ok(resources.length>=60);
 assert.ok(resources.every(x=>x[1]===version));
 assert.doesNotMatch(loader,/\/api\/admin|Authorization|Bearer |fetch\(|POST/);
});
