import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Owner-only CSS should not participate in guest first paint. Real Chromium
// checks login, 404/retry and cached reopen with an in-memory auth endpoint;
// the test cannot write to production D1 or modify an account.
export async function runOwnerStylesLazy1088Smoke(browser,base){
 const ctx=await browser.newContext({viewport:{width:1366,height:850}});
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const styles=['pandora-studio-owner-dock.css','pandora-studio-progression-owner-editor.css'];
 const requests=[],errors=[],writes=[];
 let failFirst=true,logins=0;
 const headers={'access-control-allow-origin':'*',
  'access-control-allow-headers':'Content-Type,Authorization',
  'access-control-allow-methods':'GET,POST,OPTIONS'};
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=req.url(),method=req.method();
  if(url.startsWith(base+'/')){
   const file=new URL(url).pathname.split('/').pop();
   if(styles.includes(file)){
    requests.push({file,url,method});
    if(file===styles[0]&&failFirst){
     failFirst=false;
     return route.fulfill({status:404,contentType:'text/css',
      body:'/* simulated missing owner stylesheet */'});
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
  return reply({error:'not available'},404);
 });
 const page=await ctx.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:45000});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  assert.equal(requests.length,0,'Guest never downloads owner styles');
  assert.equal(await page.evaluate(()=>window.PandoraStudioOwnerStyles?.ready?.()),false);
  assert.equal(await page.locator('#ownerDock').count(),0);
  const login=async()=>{
   await page.keyboard.press('Control+Alt+Shift+P');
   await page.getByRole('dialog',{name:'Служебный вход'})
    .waitFor({state:'visible',timeout:15000});
   await page.locator('input[placeholder="Пароль администратора"]')
    .fill('Correct admin password!');
   const button=page.locator('.modal').getByRole('button',{name:'Войти',exact:true});
   await button.click();
   return button;
  };
  const failed=await login();
  await page.locator('.modal .error').getByText(/Owner stylesheet failed/)
   .waitFor({state:'visible',timeout:15000});
  assert.equal(await page.locator('#ownerDock').count(),0,
   'CSS failure must not mount an unstyled owner drawer');
  assert.equal(await page.locator('#authState').count(),0,
   'CSS error must not grant an owner editing session');
  assert.equal(await failed.isEnabled(),true,'Login must be retryable after a failed stylesheet');
  assert.deepEqual(requests.map(x=>x.file),[styles[0]],
   'A failed first stylesheet must not start unrelated owner CSS');
  await failed.click();
  await page.locator('#ownerDock').waitFor({state:'visible',timeout:15000});
  assert.equal(await page.evaluate(()=>window.PandoraStudioOwnerStyles?.ready?.()),true);
  const release=JSON.parse(readFileSync(new URL('../site-version.json',import.meta.url),'utf8')).release;
  assert.ok(requests.every(x=>x.method==='GET'&&x.url.includes('?v='+release)));
  assert.deepEqual(requests.map(x=>x.file),[styles[0],styles[0],styles[1]],
   'Retry must preserve successful CSS loads and request missing files only');
  const css=await page.locator('#ownerDock').evaluate(el=>({
   position:getComputedStyle(el).position,
   display:getComputedStyle(el).display
  }));
  assert.equal(css.position,'fixed','Owner drawer must have real styling');
  assert.notEqual(css.display,'none');
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('dialog',{name:'Управление сайтом'})
   .waitFor({state:'visible',timeout:10000});
  await page.getByRole('button',{name:'Выключить редактирование'}).click();
  assert.equal(await page.locator('#ownerDock').count(),0);
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('button',{name:'Включить редактирование'}).click();
  await page.locator('#ownerDock').waitFor({state:'visible'});
  assert.equal(requests.length,3,'Owner session toggle must reuse both loaded CSS files');
  assert.equal(logins,2,'Only two explicitly authorized attempts were made');
  assert.deepEqual(writes,[],'CSS loader must never POST to D1 or accounts');
  assert.deepEqual(errors,[],'Owner style path must not cause JS exceptions');
  console.log('Chromium 1088: guest no CSS, 404/login retry, version-pinned owner CSS, cached toggle, no D1 writes');
 }finally{await ctx.close()}
}