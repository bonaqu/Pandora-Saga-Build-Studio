import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {relayLocalAsset} from './helpers/local-asset-relay.mjs';

// Real browser: guest loads no history source, verified owner may open it.
// A failed first GET must expose retry without privileged backend writes.
export async function runOwnerHistoryLazy1087Smoke(browser,base){
 // localhost intentionally starts in archive-fixture mode and never reads
 // the mocked D1 overrides. Use a separate public origin for this test so
 // the real app exercises mandatory D1 catalog + overrides + checkpoint.
 const publicOrigin='http://pandora-owner-history-1087.test';
 const ctx=await browser.newContext({viewport:{width:1366,height:850}});
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const observed=[],bookRequests=[],errors=[],writes=[];
 let failedFirst=true,overrideReads=0;
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=req.url(),method=req.method();
  if(url.startsWith(publicOrigin+'/')){
   if(/\/pandora-studio-hero-book\.js(?:\?|$)/.test(url))bookRequests.push({url,method});
   if(/\/pandora-studio-owner-change-review\.js(?:\?|$)/.test(url)){
    observed.push({url,method});
    if(failedFirst){failedFirst=false;return route.fulfill({
     status:404,contentType:'text/plain',body:'Temporary test network error'
    })}
   }
   return relayLocalAsset(route,base+url.slice(publicOrigin.length));
  }
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'Content-Type,Authorization',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  const reply=(value,status=200)=>route.fulfill({status,headers,
   contentType:'application/json',body:JSON.stringify(value)});
  if(method==='OPTIONS')return reply({},204);
  const path=new URL(url).pathname;
  if(path==='/api/overrides'&&method==='GET'){
   overrideReads++;
   return reply({values:{
    'guideedit.book.ui.label.wiki':JSON.stringify({ru:'Тестовая RU подпись',en:'Test EN caption'}),
    'guideedit.book.ui.label.book-configured-enhancements-5a885897':
     JSON.stringify({ru:'Настроенные усиления QA',en:'Configured buffs QA'})
   }});
  }
  if(path.startsWith('/api/catalog/')&&path.endsWith('.json')&&method==='GET'){
   const name=path.slice('/api/catalog/'.length,-5);
   const filename=name==='stringsEn'?'strings.en':name;
   const body=readFileSync(new URL('../data/os/'+filename+'.json',import.meta.url),'utf8');
   return route.fulfill({status:200,headers:{...headers,
    'access-control-expose-headers':'X-PS-Catalog-Snapshot,X-PS-Catalog',
    'x-ps-catalog':'d1','x-ps-catalog-snapshot':'qa-history-1087'},
    contentType:'application/json',body});
  }
  if(path==='/api/admin/login'&&method==='POST'){
   assert.equal(req.postDataJSON().password,'Correct admin password!');
   return reply({token:'a'.repeat(43),expires:Date.now()+600000});
  }
  if(method!=='GET'){writes.push(path);return reply({error:'Test blocks writes'},403)}
  return reply({error:'not available'},404);
 });
 const page=await ctx.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await page.goto(publicOrigin+'/',{waitUntil:'domcontentloaded',timeout:45000});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.ok(overrideReads>=2,'Public D1 startup must read current overrides and verify the snapshot');
  assert.equal(observed.length,0,'Guest start must never download history renderer');
  assert.equal(bookRequests.length,0,'Saved Book overrides cannot eagerly load the Book');
  assert.equal(await page.evaluate(()=>window.PandoraStudioOwnerHistoryLoader?.ready?.()),false);
  assert.equal(await page.locator('#ownerDock').count(),0);
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('dialog',{name:'Служебный вход'})
   .waitFor({state:'visible',timeout:15000});
  await page.locator('input[placeholder="Пароль администратора"]')
   .fill('Correct admin password!');
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible',timeout:15000});
  let handle=page.locator('#ownerDock [data-owner-collapse]');
  if(await handle.getAttribute('aria-expanded')!=='true')await handle.click();
  const button=page.locator('#ownerDock .owner-dock-history');
  await button.waitFor({state:'visible'});
  assert.equal(observed.length,0,'Owner login must not preload history');
  assert.equal(bookRequests.length,0,'Owner login cannot preload Book copy either');
  const firstGet=page.waitForRequest(req=>/\/pandora-studio-owner-change-review\.js/.test(req.url()),{timeout:15000});
  await button.click();
  await firstGet;
  await page.waitForFunction(()=>/Не удалось загрузить историю правок/.test(
   document.querySelector('#studioToast')?.textContent||''),
   null,{timeout:15000});
  assert.equal(observed.length,1,'Failed request must stop and allow user retry');
  assert.equal(await page.locator('.owner-manager').count(),0,'No partially rendered history');
  assert.equal(await button.isEnabled(),true,'Action remains usable on failed fetch');
  const secondGet=page.waitForRequest(req=>/\/pandora-studio-owner-change-review\.js/.test(req.url()),{timeout:15000});
  await button.click();
  await secondGet;
  await page.locator('.owner-manager').waitFor({state:'visible',timeout:20000});
  assert.equal(observed.length,2,'Retry fetches exactly one missing dependency');
  assert.equal(bookRequests.length,1,'History must load missing Book defaults through the shared loader');
  assert.equal(await page.evaluate(()=>window.PandoraStudioOwnerHistoryLoader?.ready?.()),true);
  const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
  assert.ok(observed.every(x=>x.method==='GET'&&x.url.includes('?v='+release)));
  assert.ok(bookRequests.every(x=>x.method==='GET'&&x.url.includes('?v='+release)));
  assert.match(await page.locator('.modal').innerText(),/Все ручные правки|Показано/);
  const cardCount=await page.locator('.owner-review-row').count();
  assert.ok(cardCount>=1,'Current verified D1 override must appear in real history UI');
  assert.match(await page.locator('.owner-manager').innerText(),/Тестовая RU подпись/,
   'History should show the exact mocked D1 value, not just an empty template');
  const search=page.locator('.owner-manager-search');
  await search.fill('Выбранные усиления');
  const bookRow=page.locator('.owner-review-row');
  assert.equal(await bookRow.count(),1,'Original Book caption must remain searchable before portrait use');
  assert.match(await bookRow.locator('summary').innerText(),/Надпись: Выбранные усиления/);
  assert.deepEqual(await bookRow.locator('.owner-review-before p').allTextContents(),
   ['Выбранные усиления','Configured enhancements'],'Review must retain exact RU/EN source defaults');
  assert.deepEqual(await bookRow.locator('.owner-review-after p').allTextContents(),
   ['Настроенные усиления QA','Configured buffs QA']);
  await search.fill('');
  await page.keyboard.press('Escape');
  await page.locator('.owner-manager').waitFor({state:'hidden',timeout:10000});
  await button.click();
  await page.locator('.owner-manager').waitFor({state:'visible',timeout:10000});
  assert.equal(observed.length,2,'Second history open must reuse loaded code');
  assert.equal(bookRequests.length,1,'Second history open must reuse the shared Book module');
  assert.deepEqual(writes,[],'History opening must not mutate D1');
  assert.deepEqual(errors,[],'Unexpected browser script error');
  console.log('Chromium 1087: guest zero owner JS, login then failed GET, retry, history, cached reopen, zero writes');
 }finally{await ctx.close()}
 // Both optional owner-history and Honor loaders must be able to fail at
 // bootstrap without blocking unrelated public D1 gameplay or hero builds.
 for(const missing of ['pandora-studio-owner-history-loader.js',
  'pandora-studio-honor-view-loader.js']){
  const guest=await browser.newContext({viewport:{width:1280,height:800}});
  await guest.route('**/*',route=>{
   const url=route.request().url();
   if(new URL(url).pathname.endsWith('/'+missing))return route.abort('failed');
   if(url.startsWith(base+'/'))return route.continue();
   return route.abort();
  });
  const reader=await guest.newPage();
  try{
   await reader.goto(base+'/',{waitUntil:'domcontentloaded',timeout:45000});
   await reader.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   assert.ok(await reader.locator('#raceGrid').locator('*').count()>0,
    'Missing optional '+missing+' must not lock the real editor');
  }finally{await guest.close()}
 }
 console.log('Chromium 1087: optional Honor/history loader failures do not lock public D1 editor');
}
