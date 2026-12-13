import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Browser uses real same-origin classic scripts and the local catalog fixture.
// An intentional one-time 404 exercises Wiki's existing Retry flow. No remote
// requests, credentials or production D1 mutations can leave this context.
export async function runWikiInsightsLazy1090Smoke(browser,base){
 const ctx=await browser.newContext({viewport:{width:1366,height:850}});
 const file='pandora-studio-wiki-skill-insights.js';
 const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
 const requests=[],pageErrors=[];
 let firstFail=true,remoteWrites=0;
 await ctx.route('**/*',route=>{
  const req=route.request(),url=req.url();
  if(!url.startsWith(base+'/')){
   if(req.method()!=='GET')remoteWrites++;
   return route.abort();
  }
  if(new URL(url).pathname.endsWith('/'+file)){
   requests.push({url,method:req.method()});
   if(firstFail){
    firstFail=false;
    return route.fulfill({status:404,contentType:'text/plain',
     body:'Simulated transient Wiki-insights 404'});
   }
  }
  return route.continue();
 });
 const page=await ctx.newPage();
 page.on('pageerror',error=>pageErrors.push(String(error.message)));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:45000});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal(requests.length,0,'Guest initial Hero must not fetch Wiki insights');
  assert.equal(await page.evaluate(()=>Boolean(window.PandoraWikiSkillInsights)),false);
  assert.equal(await page.evaluate(()=>window.PandoraWikiInsightsLoader?.ready?.()),false);
  await page.locator('#nav [data-tab="wiki"]').click();
  const panel=page.locator('#detailContent .wiki-page');
  const home=page.locator('#detailContent .wiki-home');
  const retry=home.getByRole('button',{name:'Повторить загрузку'});
  await retry.waitFor({state:'visible',timeout:25000});
  assert.match(await home.innerText(),/Данные вики недоступны/);
  assert.equal(requests.length,1,'First Wiki entry must request missing module exactly once');
  assert.equal(await page.locator('#startupOverlay').isVisible(),false,
   'An optional Wiki script error may not restart the verified D1 startup gate');
  assert.equal(await page.locator('[data-wiki-chapter="skill"]').isVisible(),true,
   'Optional script error must leave Wiki navigation available');
  assert.equal(await page.evaluate(()=>window.PandoraWikiInsightsLoader.ready()),false);
  await retry.click();
  await page.locator('[data-wiki-chapter="item"]:enabled').click();
  await page.locator('#detailContent .wiki-list [data-wiki-record]').first()
   .waitFor({state:'visible',timeout:30000});
  assert.equal(requests.length,2,'Retry must request just the missing source module');
  assert.equal(await page.evaluate(()=>window.PandoraWikiInsightsLoader.ready()),true);
  const model=await page.evaluate(()=>({
   hasInspect:typeof window.PandoraWikiSkillInsights?.inspect==='function',
   hasPrereq:typeof window.PandoraWikiSkillInsights?.prerequisiteParameterComparison==='function',
   hasSuccessors:typeof window.PandoraWikiSkillInsights?.successorParameterComparisons==='function'
  }));
  assert.deepEqual(model,{hasInspect:true,hasPrereq:true,hasSuccessors:true},
   'All original source-based skill explanation functions must survive');
  await page.locator('[data-wiki-chapter="skill"]').click();
  await page.locator('#detailContent .wiki-list [data-wiki-record]').first()
   .waitFor({state:'visible',timeout:30000});
  await page.locator('#detailContent .wiki-list [data-wiki-record]').first().click();
  await panel.locator('.wiki-page-title,.wiki-record-title,h2,h3').first()
   .waitFor({state:'visible',timeout:18000});
  await page.locator('[data-wiki-chapter="item"]').click();
  await page.locator('#detailContent .wiki-list [data-wiki-record]').first()
   .waitFor({state:'visible',timeout:20000});
  await page.locator('[data-wiki-chapter="skill"]').click();
  await page.locator('#detailContent .wiki-list [data-wiki-record]').first()
   .waitFor({state:'visible',timeout:20000});
  assert.equal(requests.length,2,'Subsequent Wiki navigation must reuse loaded code');
  assert.ok(requests.every(x=>x.method==='GET'&&x.url.includes('?v='+release)),
   'Wiki insights must use only the exact active release-keyed same-origin URL');
  assert.deepEqual(pageErrors,[],'Lazy Wiki must not emit uncaught JS exceptions');
  assert.equal(remoteWrites,0,'Opening an encyclopedia must never write to production D1');
  console.log('Chromium 1090: guest no insights JS; Wiki 404/retry; full skill model; cache and no D1 writes passed');
 }finally{await ctx.close()}
}
