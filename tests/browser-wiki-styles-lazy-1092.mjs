import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Same-origin CSS only, local game fixture; neither Worker nor D1 is written.
export async function runWikiStylesLazy1092Smoke(browser,base){
 const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
 const common='pandora-studio-wiki-polish.css',honor='pandora-studio-honor.css';
 const observed=[],errors=[],honorModule='pandora-studio-honor-view.js';
 // Keep both optional responses in flight. A serial implementation cannot
 // start the second request, and a blocking one cannot display the index.
 let releaseHonor;
 const held=new Promise(resolve=>{releaseHonor=resolve});
 const ctx=await browser.newContext({viewport:{width:1280,height:850}});
 await ctx.route('**/*',async route=>{
  const url=route.request().url();
  if(!url.startsWith(base+'/'))return route.abort();
  const name=new URL(url).pathname.split('/').pop();
  if([common,honor,honorModule].includes(name))
   observed.push({name,url,method:route.request().method()});
  if(name===honor||name===honorModule)await held;
  return route.continue();
 });
 const page=await ctx.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal(observed.length,0,'Guest start must never download Wiki/Honor CSS');
  assert.equal(await page.locator('link[data-wiki-style-lazy]').count(),0);
  // Hold the real source read behind an explicit barrier. The index page
  // and navigation must respond before a single unverified row is shown.
  await page.evaluate(()=>{
   const real=window.PandoraWikiCatalog;
   const paused=new Promise(resolve=>{window.resumeWikiFixture=resolve});
   window.wikiSourceCalls=0;
   window.PandoraWikiCatalog={...real,async load(...args){
    window.wikiSourceCalls++;
    await paused;
    return real.load(...args);
   }};
  });
  await Promise.all([
   ...[honor,honorModule].map(name=>page.waitForRequest(request=>
    new URL(request.url()).pathname==='/'+name,{timeout:12000})),
   page.locator('#nav [data-tab="wiki"]').click()
  ]);
  await page.locator('#detailContent .wiki-home').waitFor({state:'visible',timeout:30000});
  assert.equal(observed.filter(x=>x.name===common).length,1);
  assert.equal(observed.filter(x=>x.name===honor).length,1);
  assert.equal(observed.filter(x=>x.name===honorModule).length,1);
  assert.equal(await page.evaluate(()=>window.PandoraStudioHonorViewLoader.ready()),false);
  assert.equal(await page.evaluate(()=>window.PandoraWikiStylesLoader?.ready()),true);
  assert.equal(await page.evaluate(()=>window.PandoraWikiStylesLoader?.ready({honor:true})),false);
  const pendingSearch=page.locator('.wiki-home-finder input');
  await pendingSearch.fill('меч');
  assert.equal(await page.locator('[data-home-result]').count(),0);
  assert.equal(await page.locator('.wiki-home-results[aria-busy="true"]').count(),1);
  await pendingSearch.press('Escape');
  await page.locator('.wiki-home [data-wiki-chapter="monster"]').click();
  await page.locator('.wiki-controls [data-wiki-chapter="skill"]').click();
  assert.equal(await page.locator('[data-wiki-record]').count(),0);
  await page.evaluate(()=>window.resumeWikiFixture());
  await page.locator('.wiki-list [data-wiki-record]').first().waitFor({state:'visible',timeout:30000});
  assert.equal(await page.locator('[data-wiki-chapter][aria-pressed="true"]').getAttribute('data-wiki-chapter'),'skill');
  assert.equal(await page.locator('.wiki-skill-type').count(),1);
  assert.equal(await page.locator('.wiki-layout').count(),1);
  assert.equal(await page.evaluate(()=>window.wikiSourceCalls),1,
   'Rapid chapter changes share the pending verified read');
  // Honor is still unavailable, but other verified chapters already work.
  // Leave the pending chapter before either of its resources finishes.
  const chapter=key=>page.locator('#detailContent [data-wiki-chapter="'+key+'"]');
  await chapter('honor').click();
  await page.locator('.wiki-controls [data-wiki-chapter="honor"][aria-pressed="true"]')
   .waitFor({state:'visible'});
  await chapter('monster').click();
  const first=page.locator('.wiki-list [data-wiki-record]').first();
  await first.waitFor({state:'visible'});
  const selected=await first.getAttribute('data-wiki-record');
  releaseHonor();
  await page.waitForFunction(()=>window.PandoraWikiStylesLoader.ready({honor:true})&&
   window.PandoraStudioHonorViewLoader.ready(),null,{timeout:20000});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await chapter('monster').getAttribute('aria-pressed'),'true');
  assert.equal(await first.getAttribute('data-wiki-record'),selected);
  assert.equal(await page.locator('.wiki-layout-honor').count(),0,'Late Honor must not replace another chapter');
  await chapter('honor').click();
  await page.locator('.wiki-page .wiki-honor-title').waitFor({state:'visible',timeout:30000});
  assert.equal(observed.filter(x=>x.name===common).length,1);
  assert.equal(observed.filter(x=>x.name===honor).length,1);
  await page.locator('#dockClose').click();
  assert.equal(await page.locator('link[data-wiki-style-lazy]').count(),2);
  assert.equal(observed.filter(x=>x.name===honorModule).length,1);
  assert.equal(observed.length,3,'Only one request per resource');
  assert.equal(observed.every(x=>x.method==='GET'&&x.url.includes('?v='+release)),true,
   'Optional CSS must be read-only and pinned to the current published release');
  assert.deepEqual(errors,[]);
  // A direct article URL may render the Wiki while the workbench panel is
  // not yet marked is-open. Cache-hit CSS must not discard that render.
  await page.goto(base+'/#wiki/item/1',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.locator('#detailContent .wiki-page h3')
   .waitFor({state:'visible',timeout:30000});
  assert.equal(await page.locator('#detailPanel').getAttribute('aria-modal'),'true');
  assert.deepEqual(errors,[]);
 }finally{releaseHonor();await ctx.close()}

 // A failing stylesheet leaves an explicit in-panel Retry rather than
 // opening an unstyled article. Successfully fetched siblings stay cached.
 const retryCtx=await browser.newContext({viewport:{width:1280,height:850}});
 let failOnce=true,polishAttempts=0,honorAttempts=0;
 await retryCtx.route('**/*',route=>{
  const url=route.request().url();
  if(!url.startsWith(base+'/'))return route.abort();
  const name=new URL(url).pathname.split('/').pop();
  if(name===common){polishAttempts++;if(failOnce){failOnce=false;return route.abort('failed')}}
  if(name===honor)honorAttempts++;
  return route.continue();
 });
 // On 2G an ordinary visit and a stylesheet retry must preserve data.
 await retryCtx.addInitScript(()=>Object.defineProperty(navigator,'connection',{
  value:{effectiveType:'2g',saveData:false},configurable:true
 }));
 const retryPage=await retryCtx.newPage();
 retryPage.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await retryPage.goto(base+'/',{waitUntil:'domcontentloaded'});
  await retryPage.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await retryPage.locator('#nav [data-tab="wiki"]').click();
  const retry=retryPage.getByRole('button',{name:'Повторить загрузку оформления'});
  await retry.waitFor({state:'visible',timeout:20000});
  assert.equal(await retryPage.locator('.wiki-layout').count(),0,
   'Broken stylesheet must not display partially styled Wiki');
  await retry.click();
  await retryPage.locator('#detailContent .wiki-home').waitFor({state:'visible',timeout:30000});
  assert.equal(polishAttempts,2);
  assert.equal(honorAttempts,0,'2G does not preload the optional stylesheet');
  assert.equal(await retryPage.evaluate(()=>window.PandoraWikiStylesLoader?.ready()),true);
  assert.deepEqual(errors,[]);
 }finally{await retryCtx.close()}

 // Async resource resolution after leaving the dock may not reopen Wiki.
 const late=await browser.newContext({viewport:{width:1280,height:850}});
 let releaseCommon;
 const heldCommon=new Promise(resolve=>{releaseCommon=resolve});
 await late.route('**/*',async route=>{
  const url=route.request().url();
  if(!url.startsWith(base+'/'))return route.abort();
  if(new URL(url).pathname.endsWith('/'+common))await heldCommon;
  return route.continue();
 });
 const latePage=await late.newPage();
 latePage.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await latePage.goto(base+'/',{waitUntil:'domcontentloaded'});
  await latePage.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await Promise.all([
   latePage.waitForRequest(request=>new URL(request.url()).pathname==='/'+common),
   latePage.locator('#nav [data-tab="wiki"]').click()
  ]);
  await latePage.locator('#dockClose').click();
  releaseCommon();
  await latePage.waitForFunction(()=>window.PandoraWikiStylesLoader?.ready(),null,
   {timeout:20000});
  assert.equal(await latePage.locator('#detailPanel').evaluate(el=>
   el.classList.contains('is-open')),false);
  assert.equal(await latePage.locator('#detailContent .wiki-layout').count(),0,
   'Finished stylesheet download must not remount a closed Wiki');
  assert.deepEqual(errors,[]);
 }finally{releaseCommon();await late.close()}
 console.log('Chromium 1092: guest 0 CSS, parallel optional Honor, independent index, late switch, 2G, retry and closed dock passed');
}
