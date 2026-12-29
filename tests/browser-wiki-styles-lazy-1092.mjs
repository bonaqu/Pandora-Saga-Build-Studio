import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Same-origin CSS only, local game fixture; neither Worker nor D1 is written.
export async function runWikiStylesLazy1092Smoke(browser,base){
 const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
 const common='pandora-studio-wiki-polish.css',honor='pandora-studio-honor.css';
 const observed=[],errors=[];
 const ctx=await browser.newContext({viewport:{width:1280,height:850}});
 await ctx.route('**/*',route=>{
  const url=route.request().url();
  if(!url.startsWith(base+'/'))return route.abort();
  const name=new URL(url).pathname.split('/').pop();
  if(name===common||name===honor)observed.push({name,url,method:route.request().method()});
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
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('#detailContent .wiki-home').waitFor({state:'visible',timeout:30000});
  assert.equal(observed.filter(x=>x.name===common).length,1);
  assert.equal(observed.filter(x=>x.name===honor).length,0,
   'Normal chapters must not preload Honor-only stylesheet');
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
  await page.locator('#detailContent [data-wiki-chapter="honor"]').click();
  await page.locator('#detailContent .wiki-layout-honor').waitFor({state:'visible',timeout:30000});
  await page.waitForFunction(()=>window.PandoraWikiStylesLoader?.ready({honor:true}),null,
   {timeout:20000});
  assert.equal(observed.filter(x=>x.name===common).length,1);
  assert.equal(observed.filter(x=>x.name===honor).length,1);
  await page.locator('#dockClose').click();
  assert.equal(await page.locator('link[data-wiki-style-lazy]').count(),2);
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
 }finally{await ctx.close()}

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
  assert.equal(honorAttempts,0);
  assert.equal(await retryPage.evaluate(()=>window.PandoraWikiStylesLoader?.ready()),true);
  assert.deepEqual(errors,[]);
 }finally{await retryCtx.close()}

 // Async resource resolution after leaving the dock may not reopen Wiki.
 const late=await browser.newContext({viewport:{width:1280,height:850}});
 let signalStart;
 const started=new Promise(resolve=>{signalStart=resolve});
 await late.route('**/*',async route=>{
  const url=route.request().url();
  if(!url.startsWith(base+'/'))return route.abort();
  if(new URL(url).pathname.endsWith('/'+common)){
   signalStart();
   await new Promise(resolve=>setTimeout(resolve,750));
  }
  return route.continue();
 });
 const latePage=await late.newPage();
 latePage.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await latePage.goto(base+'/',{waitUntil:'domcontentloaded'});
  await latePage.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await latePage.locator('#nav [data-tab="wiki"]').click();
  await started;
  await latePage.locator('#dockClose').click();
  await latePage.waitForFunction(()=>window.PandoraWikiStylesLoader?.ready(),null,
   {timeout:20000});
  assert.equal(await latePage.locator('#detailPanel').evaluate(el=>
   el.classList.contains('is-open')),false);
  assert.equal(await latePage.locator('#detailContent .wiki-layout').count(),0,
   'Finished stylesheet download must not remount a closed Wiki');
  assert.deepEqual(errors,[]);
 }finally{await late.close()}
 console.log('Chromium 1092: guest 0 CSS, Wiki-only, Honor-on-demand, 404/retry, stale closed dock passed');
}
