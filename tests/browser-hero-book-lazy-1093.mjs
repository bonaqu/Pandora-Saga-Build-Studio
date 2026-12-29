import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runHeroBookTimeout1093Smoke} from './browser-hero-book-timeout-1093.mjs';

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
   if(failOnce){failOnce=false;return route.fulfill({status:404,
    contentType:'text/plain',body:'Temporary test error'})}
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
  await page.locator('#hero').focus();
  await page.locator('#hero').press('Enter');
  const retry=page.getByRole('button',{name:'Повторить загрузку Книги героя'});
  await retry.waitFor({state:'visible',timeout:20000});
  assert.equal(await page.locator('#stageAttributes').getByRole('button',{
   name:'Вернуть портрет'}).evaluate(node=>node===document.activeElement),true,
   'Keyboard opening and rejection must keep focus on a visible close control');
  await retry.press('ArrowRight');
  await retry.press('ArrowLeft');
  assert.deepEqual(errors,[],'Arrow keys before Book initialization must be harmless');
  assert.equal(await page.locator('#stageAttributes [role="alert"]').innerText(),
   'Не удалось загрузить Книгу героя. Попробуйте ещё раз.',
   'Public Book failure must not expose internal English diagnostics');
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
  await page.locator('#stageAttributes').getByRole('button',{name:'Вернуть портрет'}).click();
  await page.locator('#stageAttributes').waitFor({state:'hidden'});
  assert.equal(await page.locator('#hero').evaluate(node=>node===document.activeElement),true);
  await page.locator('#hero').click();
  await page.locator('#stageAttributes .stage-book-page').waitFor({state:'visible'});
  assert.equal(observed.length,2,'Reopening book must reuse loaded code');
  assert.deepEqual(errors,[]);
  assert.deepEqual(writes,[]);
  console.log('Chromium 1093: guest no Book module, 404/retry, keyboard, exact release and cached reopen passed');
 }finally{await context.close()}
 await runDelayedBookSmoke(browser,base);
 await runExternalFocusSmoke(browser,base);
 await runHeroBookTimeout1093Smoke(browser,base);
}

async function runDelayedBookSmoke(browser,base){
 for(const initialLanguage of ['ru','en']){
  const context=await browser.newContext({viewport:{width:1366,height:850}});
  const errors=[];
  let releaseRequest,requests=0,closed=false;
  const held=new Promise(resolve=>{releaseRequest=resolve});
  await context.addInitScript(language=>localStorage.setItem('ps-build-lang',language),initialLanguage);
  await context.route('**/*',async route=>{
   const url=route.request().url();
   if(!url.startsWith(base+'/'))return route.abort();
   if(new URL(url).pathname.endsWith('/pandora-studio-hero-book.js')){
    requests++;await held;
    if(closed)return;
   }
   return route.continue();
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(String(error.message)));
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   // Observe the cold turn at the end of the user action, independent of
   // the runner's frame rate. The held module must not block cover motion.
   await page.locator('#hero').evaluate(async(hero,interrupt)=>{
    await hero.decode();
    hero.addEventListener('keydown',()=>{
     const frame=hero.closest('.portrait-frame');
     const lid=frame.querySelector('.stage-book-lid');
     const rotation=lid?.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
     const edge=frame.querySelector('.stage-book-edge');
     window.coldTurn=Boolean(rotation&&edge&&getComputedStyle(edge).pointerEvents==='none');
     if(interrupt&&rotation){
      rotation.currentTime=rotation.effect.getTiming().duration/2;
      const progress=window.PandoraHeroBookLoader.stopBinding();
      window.coldTurnClean=progress>0&&progress<.35&&rotation.playState==='idle'&&
       !frame.style.clipPath&&!frame.querySelector('.stage-book-edge,.stage-book-spine,.stage-book-lid')&&
       [...frame.parentElement.querySelectorAll('.equipment-rail')].every(x=>!x.style.translate);
     }
    },{once:true});
   },initialLanguage==='en');
   await page.locator('#hero').focus();
   await page.locator('#hero').press('Enter');
   assert.equal(await page.evaluate(()=>window.coldTurn),true);
   if(initialLanguage==='en')assert.equal(await page.evaluate(()=>window.coldTurnClean),true);
   await page.locator('#stageAttributes [role="status"]').waitFor({state:'visible'});
   assert.equal(await page.locator('#stageAttributes button').evaluate(
    node=>node===document.activeElement),true,'Loading must retain keyboard focus');
   const nextLanguage=initialLanguage==='ru'?'en':'ru';
   await page.locator('#locale [data-locale="'+nextLanguage+'"]').click();
   await page.waitForFunction(language=>document.documentElement.lang===language,nextLanguage);
   await page.evaluate(()=>{
    const level=document.querySelector('#level');
    level.value='45';level.dispatchEvent(new Event('input',{bubbles:true}));
   });
   const close=page.locator('#stageAttributes').getByRole('button',{
    name:nextLanguage==='en'?'Return to portrait':'Вернуть портрет'
   });
   await close.press('ArrowRight');
   assert.deepEqual(errors,[],'Pending Book keyboard must not read an absent module');
   await close.click();
   await page.locator('#stageAttributes').waitFor({state:'hidden'});
   assert.equal(await page.locator('#hero').evaluate(node=>node===document.activeElement),true);
   releaseRequest();
   await page.waitForFunction(()=>window.PandoraHeroBookLoader.ready());
   assert.equal(await page.locator('#stageAttributes').isHidden(),true,
    'Late load after close must not reopen the Book');
   await page.locator('#hero').click();
   await page.locator('#stageAttributes .stage-book-page').waitFor({state:'visible'});
   assert.equal(await page.locator('#level').inputValue(),'45',
    'A level change during loading must survive the delayed render');
   assert.equal(requests,1,'Rerender, language switch and close share one lazy request');
   assert.equal(await page.locator('#stageAttributes').getByRole('button',{
    name:nextLanguage==='en'?'Return to portrait':'Вернуть портрет'
   }).isVisible(),true);
   assert.deepEqual(errors,[]);
  }finally{closed=true;releaseRequest();await context.close()}
 }
 console.log('Chromium 1093: delayed RU/EN load, updated hero, close/focus, stale completion and one shared request passed');
}

async function runExternalFocusSmoke(browser,base){
 for(const fails of [false,true]){
  const context=await browser.newContext({viewport:{width:1366,height:850}});
  let releaseRequest,closed=false;
  const held=new Promise(resolve=>{releaseRequest=resolve});
  await context.route('**/*',async route=>{
   const url=route.request().url();
   if(!url.startsWith(base+'/'))return route.abort();
   if(new URL(url).pathname.endsWith('/pandora-studio-hero-book.js')){
    await held;if(closed)return;
    if(fails)return route.fulfill({status:404,body:'Unavailable'});
   }
   return route.continue();
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(String(error.message)));
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.locator('#hero').focus();await page.locator('#hero').press('Enter');
   await page.locator('#stageAttributes [role="status"]').waitFor({state:'visible'});
   // Leaving the pending Book to edit another field transfers focus ownership.
   // Completion must never blur that field (including an owner's inline edit).
   await page.locator('#pathSkillsTab').click();
   await page.locator('#pathSkillSearch').fill('Секущий');
   await page.evaluate(()=>{
    window.__bookFocusBlurs=0;
    document.querySelector('#pathSkillSearch').addEventListener('blur',()=>window.__bookFocusBlurs++);
   });
   releaseRequest();
   await page.locator(fails?'#stageAttributes [role="alert"]':
    '#stageAttributes .stage-book-page').waitFor({state:'visible',timeout:30000});
   assert.equal(await page.locator('#pathSkillSearch').evaluate(node=>node===document.activeElement),true,
    'Late Book '+(fails?'failure':'success')+' may not steal focus from an external field');
   assert.equal(await page.evaluate(()=>window.__bookFocusBlurs),0);
   assert.equal(await page.locator('#pathSkillSearch').inputValue(),'Секущий');
   assert.deepEqual(errors,[]);
  }finally{closed=true;releaseRequest();await context.close()}
 }
 console.log('Chromium 1093: pending keyboard focus and no external-field blur on late success/error passed');
}
