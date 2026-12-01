import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Actual same-origin Chromium dynamic-script paths. The login and Worker
// capability endpoint are simulated; no account or D1 write leaves the test.
export async function runOwnerToolsLazy1089Smoke(browser,base){
 const ctx=await browser.newContext({viewport:{width:1366,height:850}});
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const bilingual='pandora-studio-owner-bilingual.js';
 const progression='pandora-studio-progression-owner-editor.js';
 const observed=[],errors=[],writes=[];
 let firstProgressionFailure=true,logins=0;
 const headers={'access-control-allow-origin':'*',
  'access-control-allow-headers':'Content-Type,Authorization',
  'access-control-allow-methods':'GET,POST,OPTIONS'};
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=req.url(),method=req.method();
  if(url.startsWith(base+'/')){
   const file=new URL(url).pathname.split('/').pop();
   if([bilingual,progression].includes(file)){
    observed.push({file,url,method});
    if(file===progression&&firstProgressionFailure){
     firstProgressionFailure=false;
     return route.fulfill({status:404,contentType:'text/plain',
      body:'Simulated missing editor module'});
    }
   }
   return route.continue();
  }
  if(!url.startsWith(api+'/'))return route.abort();
  const reply=(value,status=200)=>route.fulfill({status,headers,
   contentType:'application/json',body:JSON.stringify(value)});
  if(method==='OPTIONS')return reply({},204);
  const path=new URL(url).pathname;
  if(path==='/api/admin/login'&&method==='POST'){
   assert.equal(req.postDataJSON().password,'Correct admin password!');
   logins++;return reply({token:'a'.repeat(43),expires:Date.now()+600000});
  }
  if(method!=='GET'){writes.push(path);return reply({error:'Blocked by isolated QA'},403)}
  if(path==='/api/runtime-capabilities')return reply({ownerProgressionD1:true});
  return reply({error:'not available'},404);
 });
 const page=await ctx.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:45000});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal(observed.length,0,'Guest never downloads owner bilingual or level editor');
  assert.equal(await page.evaluate(()=>window.PandoraStudioOwnerToolsLoader?.readyBilingual?.()),false);
  assert.equal(await page.evaluate(()=>window.PandoraStudioOwnerToolsLoader?.readyProgression?.()),false);
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('dialog',{name:'Служебный вход'})
   .waitFor({state:'visible',timeout:15000});
  await page.locator('input[placeholder="Пароль администратора"]')
   .fill('Correct admin password!');
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible',timeout:15000});
  assert.equal(logins,1);
  assert.deepEqual(observed.map(x=>x.file),[bilingual],
   'Owner login needs bilingual tool but never prefetches progression');
  assert.equal(await page.evaluate(()=>window.PandoraStudioOwnerToolsLoader?.readyBilingual?.()),true);
  assert.equal(await page.evaluate(()=>window.PandoraStudioOwnerToolsLoader?.readyProgression?.()),false);
  const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
  const openAdmin=async()=>{
   await page.keyboard.press('Control+Alt+Shift+P');
   await page.getByRole('dialog',{name:'Управление сайтом'}).waitFor({state:'visible'});
   return page.locator('.modal').getByRole('button',{name:'Очки за уровни'});
  };
  const button=await openAdmin();
  await button.click();
  await page.waitForFunction(()=>/Не удалось открыть редактор уровней/.test(
   document.querySelector('#studioToast')?.textContent||''),null,{timeout:16000});
  assert.equal(await page.locator('.ps-level-editor').count(),0);
  assert.deepEqual(observed.map(x=>x.file),[bilingual,progression]);
  assert.equal(await button.isEnabled(),true,'Transient 404 must leave levels action retryable');
  await button.click();
  await page.locator('.ps-level-editor').waitFor({state:'visible',timeout:15000});
  assert.equal(await page.evaluate(()=>window.PandoraStudioOwnerToolsLoader?.readyProgression?.()),true);
  assert.deepEqual(observed.map(x=>x.file),[bilingual,progression,progression]);
  assert.ok(observed.every(x=>x.method==='GET'&&x.url.includes('?v='+release)));
  await page.keyboard.press('Escape');
  await page.locator('.ps-level-editor').waitFor({state:'hidden',timeout:15000});
  const again=await openAdmin();
  await again.click();
  await page.locator('.ps-level-editor').waitFor({state:'visible',timeout:15000});
  assert.equal(observed.length,3,'Repeated owner level dialog must reuse loaded code');
  assert.equal(logins,1,'Dynamic tools cannot create additional login calls');
  assert.deepEqual(writes,[],'No owner tool load may mutate D1');
  assert.deepEqual(errors,[],'No runtime script error from lazy modules');
  console.log('Chromium 1089: guest no owner JS; owner bilingual on login; level 404/retry/cache and no D1 writes');
 }finally{await ctx.close()}
}