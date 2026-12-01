import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('only two self-contained owner stylesheets are delayed for the guest',()=>{
 const html=read('index.html');
 const styles=['pandora-studio-owner-dock.css','pandora-studio-progression-owner-editor.css'];
 for(const file of styles){
  assert.doesNotMatch(html,new RegExp('<link[^>]+href="'+file.replaceAll('.','\\.')+'\\?'),
   'Guest HTML cannot request owner-only CSS before login');
  assert.match(read(file),/(ownerDock|owner-dock|ps-level-editor)/,
   'Only real owner styles may leave critical guest CSS');
 }
 const release=JSON.parse(read('site-version.json')).release;
 assert.ok(html.includes('pandora-studio-owner-style-loader.js?v='+release));
 assert.match(html,/['"]pandora-studio-owner-style-loader\.js['"]/,
  'Optional loader must be exempt from critical bootstrap watchdog');
 assert.equal((html.match(/<script\b[^>]+src=/g)||[]).length,53);
});

test('owner CSS loader pins both files to its own release key and same origin',()=>{
 const source=read('pandora-studio-owner-style-loader.js');
 for(const regex of [/document\.currentScript/,/new URL\(self\.src,document\.baseURI\)/,
  /if\(base\.origin!==location\.origin\)throw/,
  /pandora-studio-owner-dock\.css/,
  /pandora-studio-progression-owner-editor\.css/,
  /new URL\(file\+base\.search,base\)/,/url\.origin!==base\.origin/,
  /link\.rel='stylesheet'/,/link\.dataset\.ownerStyleLazy=file/,
  /link\.onerror=\(\)=>finish/,
  /setTimeout\(\(\)=>finish\(Error\('Owner stylesheet timed out/,
  /readyFiles\.add\(file\)/,/if\(pending\)return pending/,
  /pending=null;throw error/,
  /Object\.freeze\(\{ensure,ready,files:names\}\)/])assert.match(source,regex);
 assert.doesNotMatch(source,/Authorization|Bearer |fetch\(|POST|\/api\/admin|D1_/);
});

test('owner login only publishes authorization after both styles finish',()=>{
 const app=read('pandora-studio-app.js');
 const login=app.slice(app.indexOf("const user=h('input',{value:'administrator'"),
  app.indexOf("function updateAdminHint()",app.indexOf("const user=h('input',{value:'administrator'")));
 assert.ok(login.length>700,'Owner login handler boundaries must remain inspectable');
 assert.match(login,/const data=await apiRequest\(setup\.value\?'\/api\/admin\/setup':'\/api\/admin\/login'/);
 assert.match(login,/if\(typeof data\?\.token!=='string'\|\|!data\.token\)throw/);
 assert.match(login,/const ownerStyles=window\.PandoraStudioOwnerStyles/);
 assert.match(login,/const ownerTools=window\.PandoraStudioOwnerToolsLoader/);
 assert.match(login,/if\(!ownerStyles\?\.ensure\|\|!ownerTools\?\.ensureBilingual\)/);
 assert.match(login,/await Promise\.all\(\[ownerStyles\.ensure\(\),ownerTools\.ensureBilingual\(\)\]\)/);
 assert.ok(login.indexOf('await Promise.all(')<login.indexOf('adminToken=data.token'),
  'Owner token must not unlock an unstyled editing interface');
 assert.match(login,/if\(go\.disabled\)return/);
 assert.match(login,/finally\{go\.disabled=false\}/);
 assert.match(login,/adminEditing=true/);
 assert.doesNotMatch(login,/PandoraAccountUI\?\.refresh\?\.\(\)/);
});

test('Chromium exercises guest no-CSS, failure, retry, cached owner and no D1 writes',()=>{
 const browser=read('tests/browser-owner-styles-lazy-1088.mjs');
 assert.match(read('tests/browser-smoke.mjs'),/owner-styles-lazy-1088/);
 for(const regex of [/assert\.equal\(requests\.length,0/,
  /assert\.equal\(await page\.locator\('#ownerDock'\)\.count\(\),0/,
  /assert\.equal\(await page\.evaluate\(\(\)=>window\.PandoraStudioOwnerStyles\?\.ready\?\.\(\)\),true\)/,
  /assert\.equal\(css\.position,'fixed'/,
  /assert\.equal\(requests\.length,3/,
  /assert\.deepEqual\(writes,\[\]/,
  /assert\.deepEqual\(errors,\[\]/])assert.match(browser,regex);
});
