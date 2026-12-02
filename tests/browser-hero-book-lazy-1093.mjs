import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Browser QA keeps the game catalog local and blocks production Worker/D1.
// A guest must load the Hero Book only on request, and the same downloaded
// module must be reused for subsequent opens and saved-build A/B.
export async function runHeroBookLazy1093Smoke(browser,base){
 const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
 const target='pandora-studio-hero-book.js';
 const observed=[],errors=[],writes=[];
 const context=await browser.newContext({viewport:{width:1366,height:850}});
 let failOnce=true;
 await context.route('**/*',route=>{
  const req=route.request(),url=req.url();
  if(!url.startsWith(base+'/')){if(req.method()!=='GET')writes.push(url);return route.abort()}
  const name=new URL(url).pathname.split('/').pop();
  if(name===target){
   observed.push({url,method:req.method()});
   if(failOnce){failOnce=false;return route.abort('failed')}
  }
  return route.continue();
 });
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal(observed.length,0,'Guest must not preload 182KB Hero Book code');
  assert.equal(await page.evaluate(()=>window.PandoraHeroBookLoader?.ready()),false);
  assert.equal(await page.evaluate(()=>Boolean(window.PandoraStageAttributes)),false);
  assert.equal(await page.locator('script[data-hero-book-lazy]').count(),0);
  // Opening the book is a real user action; the first lazy file is forced 404.
  await page.locator('#hero').click();
  const retry=page.getByRole('button',{name:'Повторить загрузку Книги героя'});
  await retry.waitFor({state:'visible',timeout:20000});
  assert.equal(observed.length,1);
  assert.equal(await page.locator('#stageAttributes .stage-book-page').count(),0,
   'Broken optional Book may not show a partial stale page');
  assert.equal(await page.locator('#startupOverlay').isHidden(),true,
   'Optional book must not block verified character planner or D1 gate');
  assert.equal(await page.locator('#level').inputValue(),'1');
  await retry.click();
  await page.locator('#stageAttributes .stage-book-page').waitFor({
   state:'visible',timeout:30000
  });
  assert.equal(await page.evaluate(()=>window.PandoraHeroBookLoader.ready()),true);
  assert.equal(await page.evaluate(()=>typeof window.PandoraStageAttributes.summaryRows),'function');
  assert.equal(observed.length,2,'A failed first attempt may retry but not duplicate ready JS');
  assert.equal(observed.every(x=>x.method==='GET'&&x.url.includes('?v='+release)),true,
   'Both lazy requests must use exact same-origin release-keyed GET');
  // Normal Book page changes and live numbers use the original module.
  await page.locator('#stageAttributes [data-book-page="buffs"]').click();
  await page.locator('#stageAttributes [data-book-page="buffs"][aria-selected="true"]')
   .waitFor({state:'visible'});
  await page.locator('#hero').click();
  await page.locator('#stageAttributes .stage-book-page').waitFor({state:'visible'});
  assert.equal(observed.length,2,'Reopening book must reuse loaded code');
  assert.deepEqual(errors,[]);
  assert.deepEqual(writes,[]);
  console.log('Chromium 1093: guest zero 182KB, explicit 404/retry, exact release, Book controls and single-flight passed');
 }finally{await context.close()}
}
