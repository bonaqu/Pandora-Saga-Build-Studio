import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');

test('Honor renderer is no longer downloaded during guest bootstrap',()=>{
 const html=read('index.html');
 const release=JSON.parse(read('site-version.json')).release;
 assert.match(html,new RegExp('script defer src="pandora-studio-honor-view-loader\\.js\\?v='+release.replaceAll('.','\\.')+'"'));
 assert.doesNotMatch(html,/<script[^>]+src="pandora-studio-honor-view\.js/);
 assert.equal((html.match(/<script\b[^>]+src=/g)||[]).length,53,
  'Only one small Wiki CSS controller added, Honor view remains lazy');
});

test('Honor deferred view uses only exact versioned same-origin dependencies',()=>{
 const loader=read('pandora-studio-honor-view-loader.js');
 assert.match(loader,/const base=new URL\(self\.src,document\.baseURI\)/);
 assert.match(loader,/if\(base\.origin!==location\.origin\)throw/);
 assert.match(loader,/new URL\('pandora-studio-honor-view\.js'\+base\.search,base\)/);
 assert.match(loader,/target\.pathname\.slice/);
 assert.match(loader,/element\.async=true/);
 assert.match(loader,/element\.dataset\.honorLazy/);
 assert.match(loader,/element\.onerror=\(\)=>finish/);
 assert.match(loader,/setTimeout\(\(\)=>finish\(Error\('Honor view module timed out'\)\),20000\)/);
 assert.match(loader,/pending=download\(\)\.then/);
 assert.match(loader,/pending=null;throw error/);
 assert.match(loader,/root\.PandoraStudioHonorViewLoader=Object\.freeze/);
 assert.doesNotMatch(loader,/\/api\/|ADMIN_SETUP_TOKEN|localStorage|fetch\(/);
});

test('Honor load errors are presented without blanking editor or weakening D1',()=>{
 const app=read('pandora-studio-app.js');
 const start=app.indexOf("if(wikiSelection.type==='honor'){");
 const end=app.indexOf("\n const classLabel=id=>",start);
 assert.ok(start>0&&end>start,'Honor chapter source boundary');
 const honor=app.slice(start,end);
 assert.match(honor,/const renderHonor=\(\)=>/);
 assert.match(honor,/wikiSelection\.type!=='honor'/);
 assert.match(honor,/window\.PandoraStudioHonorViewLoader\?\.ready\?\.\(\)/);
 assert.match(honor,/role:'status'/);
 assert.match(honor,/role:'alert'/);
 assert.match(honor,/honorFailed=false;renderHonor\(\)/);
 assert.match(honor,/const request=initialHonor\|\|loader\.ensure\(\)/);
 assert.match(honor,/initialHonor=null;\s*honorPending=request\.then/);
 assert.match(honor,/root\.isConnected&&activeTab==='wiki'/);
 assert.match(honor,/window\.PandoraHonorView\.render\(/);
 assert.match(app,/window\.PandoraWikiCatalog\.validateCharacterCatalog\(data\)/);
 assert.match(app,/expectedSnapshot:activeCatalogSnapshot/);
 assert.match(app,/expectedOverrides:override/);
 assert.match(read('tests/browser-smoke.mjs'),/honor-lazy-1086/);
});

test('original Honor source and RU/EN owner content remain intact',()=>{
 const view=read('pandora-studio-honor-view.js');
 const guide=read('pandora-studio-honor-guide.js');
 assert.match(view,/root\.PandoraHonorView=Object\.freeze\(\{render,stopObserving\}\)/);
 assert.match(view,/honorOwnerFormCopyRows/);
 assert.match(guide,/root\.PandoraHonorGuide=Object\.freeze/);
 const browser=read('tests/browser-honor-lazy-1086.mjs');
 assert.match(browser,/assert\.equal\(requested\.length,0/);
 assert.match(browser,/assert\.equal\(requested\.length,2/);
 assert.match(browser,/assert\.equal\(writes,0/);
 assert.match(browser,/retry\.click\(\)/);
});
