import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Hold the original script beyond its deadline. A real user retry must load
// independently, and late execution of the removed script must be harmless.
export async function runHeroBookTimeout1093Smoke(browser,base){
 const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
 const bookSource=readFileSync(new URL('../pandora-studio-hero-book.js',import.meta.url),'utf8');
 const target=new URL('pandora-studio-hero-book.js?v='+release,base+'/');
 const context=await browser.newContext({viewport:{width:1366,height:850}});
 await context.addInitScript(()=>{
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:1,gender:0,job:0,level:1,attributeBuffs:{priestEnabled:false}
  }));
  sessionStorage.setItem('ps-studio-navigation.v2',JSON.stringify({origin:'stats'}));
 });
 const observed=[],errors=[],writes=[];
 let originalRoute=null,originalReleased=false;
 await context.route('**/*',route=>{
  const request=route.request(),url=request.url();
  if(request.method()!=='GET')writes.push({url,method:request.method()});
  if(!url.startsWith(base+'/'))return route.abort();
  if(new URL(url).pathname===target.pathname){
   observed.push({url,method:request.method()});
   if(observed.length===1){originalRoute=route;return;}
  }
  return route.continue();
 });
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal(observed.length,0,'Timeout recovery must not introduce an eager Book request');
  assert.equal(await page.evaluate(()=>window.PandoraHeroBookLoader.ready()),false);
  // Accelerate only the next 20-second resource deadline, after normal boot.
  // Restore native timing immediately; the successful retry uses real timers.
  await page.evaluate(()=>{
   const original=window.setTimeout.bind(window);
   window.setTimeout=(callback,delay,...args)=>{
    if(delay===20000){
     window.setTimeout=original;
     return original(callback,200,...args);
    }
    return original(callback,delay,...args);
   };
  });
  await page.locator('#hero').click();
  const retry=page.getByRole('button',{name:'Повторить загрузку Книги героя'});
  await retry.waitFor({state:'visible',timeout:10000});
  assert.ok(originalRoute,'The original network request must still be held');
  assert.equal(observed.length,1);
  assert.equal(await page.locator('script[data-hero-book-lazy]').count(),0,
   'Timed-out script must be detached before retry');
  assert.equal(await page.evaluate(()=>Boolean(window.PandoraStageAttributes)),false);
  assert.equal(await page.locator('#startupOverlay').isHidden(),true);

  await retry.click();
  await page.locator('#stageAttributes .stage-book-page').waitFor({state:'visible',timeout:10000});
  assert.equal(originalReleased,false,'Retry must succeed before the original response is released');
  assert.equal(observed.length,2,'Retry must create an independent network request');
  const firstUrl=new URL(observed[0].url),retryUrl=new URL(observed[1].url);
  assert.equal(firstUrl.href,target.href,'First request keeps the exact release URL');
  assert.equal(retryUrl.origin,target.origin);
  assert.equal(retryUrl.pathname,target.pathname);
  assert.equal(retryUrl.searchParams.get('v'),release);
  assert.equal(retryUrl.searchParams.get('bookRetry'),'1');
  assert.deepEqual([...retryUrl.searchParams.keys()],['v','bookRetry']);
  assert.equal(observed.every(entry=>entry.method==='GET'),true);
  await page.evaluate(()=>{
   window.__psBookApiBeforeStale=window.PandoraStageAttributes;
  });
  const bookHp=async()=>Number((await page.locator('#stageBookPanel .stage-result-tile')
   .first().locator('strong').innerText()).replace(/[^\d.-]/g,''));
  const originHp=async()=>Number((await page.locator('#originHp').innerText()).replace(/[^\d.-]/g,''));
  const initialHp=await bookHp();
  const attackGroup=page.locator('#stageBookPanel details.stage-result-section').nth(1);
  await attackGroup.locator('summary').click();
  assert.equal(await attackGroup.getAttribute('open'),null);
  const changeLevel=async level=>{
   await page.locator('#level').evaluate((node,value)=>{
    node.value=String(value);node.dispatchEvent(new Event('input',{bubbles:true}));
   },level);
  };
  await changeLevel(45);
  const currentHp=await bookHp();
  assert.ok(currentHp>initialHp,'Retried Book must calculate the current hero');
  assert.equal(currentHp,await originHp());
  assert.equal(await attackGroup.getAttribute('open'),null,
   'Live updates must preserve the chosen disclosure');

  // This marker runs after the real IIFE, even when its detached-script guard
  // returns early. It proves late execution actually occurred in Chromium.
  await originalRoute.fulfill({contentType:'application/javascript',
   body:bookSource+'\nwindow.__psTimedOutBookExecuted=true;'});
  originalReleased=true;
  await page.waitForFunction(()=>window.__psTimedOutBookExecuted===true,null,{timeout:10000});
  assert.equal(await page.evaluate(()=>
   window.PandoraStageAttributes===window.__psBookApiBeforeStale),true,
   'The late removed script may not replace the initialized Book API');
  assert.equal(await page.locator('#level').inputValue(),'45');
  assert.equal(await bookHp(),currentHp,'Late response must not restore old hero values');
  await changeLevel(46);
  assert.ok(await bookHp()>currentHp,'Live calculation must remain usable after the stale response');
  assert.equal(await bookHp(),await originHp());
  assert.equal(await attackGroup.getAttribute('open'),null,
   'The stale module may not reset the current Book disclosure state');
  assert.equal(await page.locator('script[data-hero-book-lazy]').count(),1);
  assert.equal(observed.length,2,'Successful recovery must keep using the loaded module');
  assert.deepEqual(errors,[]);
  assert.deepEqual(writes,[],'Timeout recovery cannot write to production services');
  console.log('Chromium 1093: stalled request timeout, independent retry, stale execution guard and live hero/disclosure passed');
 }finally{
  if(originalRoute&&!originalReleased)await originalRoute.abort().catch(()=>{});
  await context.close();
 }
}
