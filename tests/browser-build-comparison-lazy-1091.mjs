import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Real library UI, intact comparison math, local fixture catalog and mocked
// account/D1 reads. No production account request or D1 write is permitted.
export async function runBuildComparisonLazy1091Smoke(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const js='pandora-studio-build-comparison.js';
 const bookJs='pandora-studio-hero-book.js';
 const css='pandora-studio-build-comparison.css';
 const loader='pandora-studio-build-comparison-loader.js';
 const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
 const firstId='a'.repeat(32),secondId='b'.repeat(32);
 const common={race:1,job:16,gender:0,level:10,name:'Витальный жрец',
  points:{benevolence:1},stats:{Выносливость:0,Ловкость:2,Сноровка:3,Дух:4},
  equipment:{},souls:{},refinements:{},gems:{},
  vitalsBuffs:{guildHp:0,guildMp:0},attributeBuffs:{guildAll:0,priestEnabled:false}};
 const second={...structuredClone(common),level:40,name:'Жрец 40-го уровня',
  points:{benevolence:10},stats:{Выносливость:20,Ловкость:7,Сноровка:3,Дух:5},
  vitalsBuffs:{guildHp:5,guildMp:4},attributeBuffs:{guildAll:3,priestEnabled:true}};
 const library=[{id:firstId,name:'Жрец A',at:100,data:common},
  {id:secondId,name:'Жрец B',at:101,data:second}];
 const errors=[],writes=[],observed=[];
 const cors={'access-control-allow-origin':'*',
  'access-control-allow-headers':'Content-Type,Authorization',
  'access-control-allow-methods':'GET,POST,OPTIONS'};
 const guest=await browser.newContext({viewport:{width:1280,height:800}});
 await guest.route('**/*',route=>{
  const url=route.request().url();
  if(url.startsWith(base+'/')){
   if(new URL(url).pathname.endsWith('/'+loader))return route.abort('failed');
   return route.continue();
  }
  return route.abort();
 });
 const guestPage=await guest.newPage();
 try{
  await guestPage.goto(base+'/',{waitUntil:'domcontentloaded'});
  await guestPage.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await guestPage.locator('#nav [data-tab="builds"]').click();
  await guestPage.locator('.build-signin-gate').waitFor({state:'visible'});
  assert.equal(await guestPage.evaluate(()=>Boolean(window.PandoraBuildComparison)),false,
   'Guest should never load the comparison module');
  assert.equal(await guestPage.evaluate(()=>Boolean(window.PandoraStageAttributes)),false,
   'Guest opening the sign-in gate must not fetch Hero Book or A/B summaryRows');
  assert.equal(await guestPage.locator('.build-card').count(),0);
  assert.equal(await guestPage.locator('link[data-build-comparison-lazy]').count(),0);
 }finally{await guest.close()}

 const context=await browser.newContext({viewport:{width:1240,height:850}});
 await context.addInitScript(({library})=>{
  localStorage.setItem('ps-build-library-secret.v1','c'.repeat(64));
  localStorage.setItem('ps-account-session.v1',JSON.stringify({
   token:'t'.repeat(43),username:'comparison_user',expires:Number.MAX_SAFE_INTEGER
  }));
  localStorage.setItem('ps-build-owner-scope.v1','account:comparison_user');
  localStorage.setItem('ps-build-library.v1',JSON.stringify(library));
 },{library});
 let failFirst=true;
 await context.route('**/*',async route=>{
  const request=route.request(),url=request.url(),method=request.method();
  if(url.startsWith(base+'/')){
   const name=new URL(url).pathname.split('/').pop();
   if(name===js||name===css||name===bookJs){
    observed.push({name,url,method});
    if(name===js&&failFirst){
     failFirst=false;
     return route.abort('failed');
    }
   }
   return route.continue();
  }
  if(!url.startsWith(api+'/'))return route.abort();
  const path=new URL(url).pathname;
  const reply=(value,status=200)=>route.fulfill({status,headers:cors,
   contentType:'application/json',body:JSON.stringify(value)});
  if(method==='OPTIONS')return reply({},204);
  if(method!=='GET'){writes.push({path,method});return reply({error:'Read-only QA'},403)}
  if(path==='/api/overrides')return reply({values:{}});
  if(path==='/api/account/me')return reply({account:{username:'comparison_user'}});
  if(path==='/api/library')return reply({records:[]});
  return reply({error:'Read-only fixture unavailable'},404);
 });
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal(observed.length,0,'Authenticated startup still cannot preload optional comparison');
  await page.locator('#nav [data-tab="builds"]').click();
  const retry=page.getByRole('button',{name:'Повторить загрузку'});
  await retry.waitFor({state:'visible',timeout:20000});
  assert.equal(await page.locator('.build-card').count(),2,
   'Optional A/B code failure must never hide saved cards or actions');
  assert.equal(await page.locator('.build-name-input').count(),1,
   'Save/open controls must remain accessible while comparison is offline');
  const cardSkin=await page.locator('.build-card-compare').first().evaluate(el=>{
   const style=getComputedStyle(el);
   return{border:style.borderTopWidth,background:style.backgroundColor};
  });
  assert.deepEqual(cardSkin,{border:'0px',background:'rgba(0, 0, 0, 0)'},
   'Saved-card styling cannot depend on the optional A/B model/CSS request');
  assert.equal(await page.locator('[data-build-compare]').count(),1,
   'Comparison shell stays visible and retryable when its model is offline');
  assert.equal(await page.evaluate(()=>window.PandoraBuildComparisonLoader?.ready()),false);
  assert.equal(await page.locator('.build-card-actions button').count()>0,true,
   'A/B failure must not block opening/deleting saved builds');
  assert.equal(observed.filter(x=>x.name===js).length,1);
  assert.equal(observed.filter(x=>x.name===css).length,1);
  assert.equal(await retry.isEnabled(),true,'Network failure must have a retry action');

  // Navigate away while the retry is in flight: a stale response cannot
  // remount the library over the active character editor.
  const requested=page.waitForRequest(req=>new URL(req.url()).pathname.endsWith('/'+js));
  await retry.click();
  await requested;
  await page.locator('#dockClose').click();
  await page.waitForFunction(()=>window.PandoraBuildComparisonLoader?.ready()===true,
   null,{timeout:20000});
  assert.equal(await page.locator('#detailPanel').evaluate(el=>
   el.classList.contains('is-open')),false,
   'Late optional resource may not reopen a closed workbench');
  assert.equal(await page.locator('.build-card:visible').count(),0,
   'Existing saved cards remain hidden while the drawer is closed');
  await page.locator('#nav [data-tab="builds"]').click();
  await page.locator('.build-card').first().waitFor({state:'visible',timeout:20000});
  assert.equal(await page.locator('.build-card').count(),2);
  assert.equal(await page.locator('.build-signin-gate').count(),0);
  assert.equal(observed.filter(x=>x.name===js).length,2,
   'Failed JS may retry once; loaded JS must not redownload on return');
  assert.equal(observed.filter(x=>x.name===css).length,1,
   'Successful stylesheet must be reused after a JS failure');
  assert.equal(observed.filter(x=>x.name===bookJs).length,1,
   'A/B must share one cached Hero Book source even across retry');

  // Entry into a logged-in library can legitimately synchronize local
  // saves via POST /api/library. That is separate from selecting A/B.
  const baselineLibraryWrites=writes.filter(x=>x.path==='/api/library').length;
  const panel=page.locator('[data-build-compare]');
  await panel.getByRole('button',{name:'Развернуть сравнение'}).click();
  const fields=panel.locator('[data-compare-select]');
  await fields.nth(0).selectOption(firstId);
  await fields.nth(1).selectOption(secondId);
  const a=panel.locator('[data-compare-a="stat.hp"]'),
   b=panel.locator('[data-compare-b="stat.hp"]');
  await a.waitFor({state:'visible',timeout:20000});
  assert.notEqual((await a.innerText()).trim(),(await b.innerText()).trim(),
   'Original A/B engine must calculate different health values');
  assert.equal(await page.locator('link[data-build-comparison-lazy="css"]').count(),1);
  assert.equal(await page.locator('script[data-build-comparison-lazy="js"]').count(),1);
  assert.equal(await page.locator('script[data-hero-book-lazy]').count(),1,
   'The A/B calculation must depend on one validated optional Hero Book');
  assert.equal(await page.evaluate(()=>window.PandoraHeroBookLoader?.ready()),true);
  assert.ok(observed.every(x=>x.method==='GET'&&x.url.includes('?v='+release)),
   'Lazy resources must use read-only GET and current release cache key');
  assert.ok(writes.every(x=>x.path==='/api/library'&&x.method==='POST'),
   'No comparison/owner/catalog write is permitted by opening A/B');
  assert.equal(writes.filter(x=>x.path==='/api/library').length,
   baselineLibraryWrites,'Selecting A/B must not save or synchronize a build');
  assert.deepEqual(errors,[],'No unhandled client errors during 404/retry and A/B');
  console.log('Chromium 1091: guest 0 resources, JS 404/retry, cached CSS, stale navigation, real A/B metrics');
 }finally{await context.close()}
}
