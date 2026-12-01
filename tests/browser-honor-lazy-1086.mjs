import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Browser requests the real same-origin Honor module only after opening its
// encyclopedia chapter. One deliberate 404 exercises visible retry without
// a D1 request or losing the other nine chapters.
export async function runHonorLazy1086Smoke(browser,base){
 const ctx=await browser.newContext({viewport:{width:1366,height:850}});
 const errors=[],requested=[];
 let firstFail=true,writes=0;
 const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
 await ctx.route('**/*',route=>{
  const req=route.request(),url=req.url();
  if(!url.startsWith(base+'/')){
   if(req.method()!=='GET')writes++;
   return route.abort();
  }
  if(/\/pandora-studio-honor-view\.js(?:\?|$)/.test(url)){
   requested.push({url,method:req.method()});
   if(firstFail){
    firstFail=false;
    return route.fulfill({status:404,contentType:'text/plain',body:'Temporary test error'});
   }
  }
  return route.continue();
 });
 const page=await ctx.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:45000});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal(requested.length,0,'Guest startup must not fetch Honor view');
  assert.equal(await page.evaluate(()=>Boolean(window.PandoraHonorView)),false);
  assert.equal(await page.evaluate(()=>window.PandoraStudioHonorViewLoader?.ready?.()),false);
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('.wiki-categories [data-wiki-chapter="item"]').waitFor({state:'visible'});
  assert.equal(requested.length,0,'Opening ordinary Wiki must not fetch Honor view');
  await page.locator('.wiki-categories [data-wiki-chapter="honor"]').click();
  const panel=page.locator('.wiki-page');
  const retry=panel.getByRole('button',{name:'Повторить загрузку «Чести»'});
  await retry.waitFor({state:'visible',timeout:10000});
  assert.equal(requested.length,1,'Honor click must make exactly one failed GET');
  assert.match(await panel.getByRole('alert').innerText(),/Не удалось загрузить раздел/);
  assert.equal(await page.locator('#startupOverlay').isVisible(),false,
   'An optional encyclopedia failure must never reactivate the D1 startup gate');
  assert.equal(await page.locator('.wiki-categories [data-wiki-chapter="item"]').isVisible(),true,
   'A failed optional module must leave the other Wiki chapters navigable');
  await retry.click();
  await panel.locator('.wiki-honor-title').waitFor({state:'visible',timeout:20000});
  assert.equal(requested.length,2,'Retry fetches exactly one missing dependency');
  assert.equal(await page.evaluate(()=>window.PandoraStudioHonorViewLoader?.ready?.()),true);
  assert.equal(await panel.locator('.wiki-honor-rank').count(),12);
  assert.equal(await page.locator('.wiki-honor-nav-link').count(),5,
   'Honor navigation is in the left list panel, not inside the right article');
  assert.ok(requested.every(x=>x.method==='GET'&&
   x.url.includes('?v='+release)),'Honor loader must use exact same release cache key');
  await page.locator('.wiki-categories [data-wiki-chapter="item"]').click();
  await page.locator('.wiki-categories [data-wiki-chapter="honor"]').click();
  await panel.locator('.wiki-honor-title').waitFor({state:'visible',timeout:15000});
  assert.equal(requested.length,2,'Returning to Honor must reuse cached module');
  assert.deepEqual(errors,[],'Honor lazy load generated a JavaScript exception');
  assert.equal(writes,0,'Honor viewing must not send D1 writes');
  console.log('Chromium 1086: guest no Honor bytes; failed request/retry; full Honor after reload; cache and no writes');
 }finally{await ctx.close()}
}