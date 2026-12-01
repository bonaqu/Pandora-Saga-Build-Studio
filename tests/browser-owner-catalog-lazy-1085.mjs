import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Browser exercises real same-origin classic scripts. Server writes are
// blocked, owner authentication and publication remain isolated fixtures.
export async function runOwnerCatalogLazy1085Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:850}});
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const lazy=[
  'pandora-os-catalog-import.js','pandora-os-catalog-diff.js',
  'pandora-os-catalog-review.js','pandora-os-catalog-human-review.js',
  'pandora-studio-catalog-safety.js','pandora-os-catalog-workbench.js'
 ];
 const observed=[],errors=[],writes=[];
 let failFirst=true;
 await context.route('**/*',async route=>{
  const req=route.request(),url=req.url(),method=req.method();
  if(url.startsWith(base+'/')){
   const name=new URL(url).pathname.split('/').pop();
   if(lazy.includes(name)){
    observed.push({name,url,method});
    if(name===lazy[0]&&failFirst){
     failFirst=false;
     return route.abort('failed');
    }
    if(name===lazy.at(-1)){
     const response=await route.fetch();
     const source=await response.text();
     // Stub ONLY the final action's backend publication UI; real six
     // modules, global exports, ordering and public click path are retained.
     return route.fulfill({response,contentType:'text/javascript',
      body:source+'\nwindow.PandoraOSCatalogWorkbench=Object.freeze({'+
       '...window.PandoraOSCatalogWorkbench,'+
       'open:()=>{window.__qaCatalogOpened=(window.__qaCatalogOpened||0)+1;return Promise.resolve()}});'});
    }
   }
   return route.continue();
  }
  if(!url.startsWith(api+'/'))return route.abort();
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'Content-Type,Authorization',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  const reply=(value,status=200)=>route.fulfill({status,headers,
   contentType:'application/json',body:JSON.stringify(value)});
  if(method==='OPTIONS')return reply({},204);
  const path=new URL(url).pathname;
  if(path==='/api/overrides'&&method==='GET')return reply({values:{}});
  if(path==='/api/admin/login'&&method==='POST'){
   assert.equal(req.postDataJSON().password,'Correct admin password!');
   return reply({token:'a'.repeat(43),expires:Date.now()+600000});
  }
  if(method!=='GET'){writes.push(path);return reply({error:'Test blocks all writes'},403)}
  return reply({error:'not available'},404);
 });
 // A failed optional owner loader must never lock a guest behind the
 // critical JS watchdog; the gameplay/D1 fixture remains fully functional.
 const guest=await browser.newContext({viewport:{width:1280,height:800}});
 await guest.route('**/*',route=>{
  const url=route.request().url();
  if(/\/pandora-studio-catalog-admin-loader\.js(?:\?|$)/.test(url))
   return route.abort('failed');
  if(url.startsWith(base+'/'))return route.continue();
  return route.abort();
 });
 const guestPage=await guest.newPage();
 try{
  await guestPage.goto(base+'/',{waitUntil:'domcontentloaded'});
  await guestPage.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal(await guestPage.evaluate(()=>
   window.PandoraStudioCatalogAdminLoader===undefined),true);
  assert.equal(await guestPage.locator('#ownerDock').count(),0);
 }finally{await guest.close()}
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal(observed.length,0,'Guest boot must not request owner catalog models');
  const ready=()=>page.evaluate(()=>({
   ready:window.PandoraStudioCatalogAdminLoader?.ready?.(),
   modules:[
    window.PandoraCatalogImport,window.PandoraCatalogDiff,
    window.PandoraOSCatalogReview,window.PandoraCatalogHumanReview,
    window.PandoraCatalogSafety,window.PandoraOSCatalogWorkbench
   ].filter(Boolean).length,
   opened:window.__qaCatalogOpened||0
  }));
  assert.deepEqual(await ready(),{ready:false,modules:0,opened:0});
  assert.equal(await page.locator('#ownerDock').count(),0);
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('dialog',{name:'Служебный вход'})
   .waitFor({state:'visible',timeout:15000});
  await page.locator('input[placeholder="Пароль администратора"]')
   .fill('Correct admin password!');
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible',timeout:15000});
  const ownerLauncher=page.locator('#ownerDock [data-owner-collapse]');
  if(await ownerLauncher.getAttribute('aria-expanded')!=='true')
   await ownerLauncher.click();
  const action=page.locator('#ownerDock .owner-dock-catalog');
  await action.waitFor({state:'visible',timeout:12000});
  // Owner action captions intentionally defer a single click so a double
  // click can edit RU/EN copy. Wait for the real first network request,
  // not for an initially non-busy button before the action even runs.
  const failedImportRequest=page.waitForRequest(req=>
   new URL(req.url()).pathname.endsWith('/'+lazy[0]),{timeout:15000});
  await action.click();
  await failedImportRequest;
  await page.waitForFunction(()=>
   document.querySelector('#ownerDock .owner-dock-catalog')
    ?.getAttribute('aria-busy')!=='true'&&
   /Не удалось загрузить инструменты каталога/.test(
    document.querySelector('#studioToast')?.textContent||''),
   null,{timeout:15000});
  assert.equal((await ready()).ready,false,'Failed first resource may not expose incomplete tools');
  assert.equal(observed.length,1,'First failure should stop sequential owner resource load');
  assert.equal(await action.isEnabled(),true,'Owner can retry failed lazy download');
  await action.click();
  await page.waitForFunction(()=>window.__qaCatalogOpened===1,null,{timeout:30000});
  const first=await ready();
  assert.equal(first.ready,true);
  assert.equal(first.modules,6);
  assert.equal(first.opened,1);
  assert.deepEqual(observed.map(x=>x.name),[lazy[0],...lazy],
   'Retry must preserve exact ordered dependency loading');
  const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
  assert.ok(observed.every(x=>x.method==='GET'&&
   x.url.includes('?v='+release)),
   'Lazy modules must use the active release URL and read-only GETs');
  await action.click();
  await page.waitForFunction(()=>window.__qaCatalogOpened===2,null,{timeout:10000});
  assert.equal(observed.length,7,'Opening catalog again must reuse the six loaded modules');
  assert.deepEqual(writes,[],'No production catalog write is authorized by opening a panel');
  assert.deepEqual(errors,[],'Unexpected browser JavaScript errors during lazy catalog open');
  console.log('Chromium 1085: guest 0 resources, failed retry, ordered six modules, owner open twice, no writes');
 }finally{await context.close()}
}
