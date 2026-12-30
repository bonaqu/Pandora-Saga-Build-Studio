// The site is loaded from Pages, with the normal production Worker and D1.
// The existing CI admin session stands in for a personal password login.
// Its bearer stays in the test runner. The browser has an opaque, local
// handle and can submit just one exact cover and one matching reset.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {validWikiCover,WIKI_COVER_KEY as key} from '../worker/pandora-studio-wiki-cover.js';

const site='https://bonaqu.github.io/Pandora-Saga-Build-Studio/';
const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
const art='.wiki-home .folio-portrait';
const file=fileURLToPath(new URL('../assets/pandora-logo.png',import.meta.url));
const setPath='/api/admin/override',resetPath='/api/admin/reset';

// Transport-independent UI scenario. The pre-release test supplies the
// isolated Worker fixture. Production supplies only the named QA session.
export async function verifyCoverUI({browser,publicValue,verifiedSession,send,readD1,arm,routeRead}){
 const contexts=[],handle=randomUUID(),writes=[];
 let proposed=null,approvedSrc=null,authenticated=false;
 const phase={name:'initial seal'};
 async function open(locale,owner=false){
  const ctx=await browser.newContext({locale,serviceWorkers:'block',
   viewport:locale==='en'?{width:390,height:844}:{width:1538,height:900}});
  contexts.push(ctx);
  await ctx.addInitScript(lang=>{
   if(location.origin!=='https://bonaqu.github.io')return;
   localStorage.setItem('ps-build-lang',lang);
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:1,gender:0,job:2,level:45}));
  },locale);
  const page=await ctx.newPage();
  page.setDefaultTimeout(15000);
  await ctx.route('**/*',async route=>{
   const req=route.request(),url=req.url();
   const isApi=url.startsWith(api+'/api/');
   if(!isApi&&!url.startsWith(site))return route.abort();
   if(['GET','HEAD','OPTIONS'].includes(req.method()))
    return routeRead?routeRead(route):route.continue();
   if(!owner||!isApi||req.method()!=='POST')return route.abort();
   const path=url.slice(api.length),body=req.postDataJSON();
   // Only the password interaction is adapted. Verify the short-lived QA
   // session against the live admin status endpoint before enabling the UI.
   if(path==='/api/admin/login'&&!authenticated&&body.password===handle){
    if(!await verifiedSession())return route.abort();
    authenticated=true;
    return route.fulfill({status:200,json:{token:handle},
     headers:{'access-control-allow-origin':new URL(site).origin}});
   }
   if(!authenticated||body?.key!==key||req.headers().authorization!=='Bearer '+handle)
    return route.abort();
   if(path===setPath&&proposed===null&&approvedSrc&&body.expectedValue===null&&
      Object.keys(body).sort().join(',')==='expectedValue,key,value'&&validWikiCover(body.value)){
    const c=JSON.parse(body.value);
    if(c.src!==approvedSrc||c.shape!=='panel'||c.mode!=='contain'||c.zoom!==100)
     return route.abort();
    // Record exactly what may be removed, before a response can get lost.
    arm(body.value);
    proposed=body.value;
   }else if(path!==resetPath||!proposed||body.expectedValue!==proposed||
     Object.keys(body).sort().join(',')!=='expectedValue,key'||
     writes.length!==1)return route.abort();
   writes.push(path);
   return send(route);
  });
  await page.goto(site+'?cover-check='+randomUUID(),{waitUntil:'domcontentloaded',timeout:45000});
  await home(page);
  assert.equal(await page.locator('html').getAttribute('lang'),locale);
  return page;
 }
 async function home(page){
  await page.waitForFunction(()=>document.querySelector('#startupOverlay')?.hidden===true&&
   !document.querySelector('#nav')?.closest('[inert]'),null,{timeout:40000});
  assert.equal(await page.locator('meta[name=ps-studio-release]').getAttribute('content'),'2026.12.30.1149');
  if(!await page.locator('.wiki-home').isVisible())await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator(art).waitFor({state:'visible'});
 }
 async function guest(page,expected,reload=true){
  if(reload){await page.reload({waitUntil:'domcontentloaded',timeout:40000});await home(page)}
  assert.equal(await page.locator('.folio-cover-edit,#ownerDock').count(),0);
  const img=page.locator(art+':not(.is-chapter) '+(expected?'.folio-crop[data-shape="panel"] img':'.folio-seal'));
  await img.evaluate(pic=>pic.decode());
  if(expected)assert.ok(await img.getAttribute('src')===JSON.parse(expected).src,'Public picture differs');
  else assert.equal(await img.getAttribute('src'),'assets/wiki/folio/seal.svg');
  await page.waitForFunction(pic=>pic.naturalWidth>0&&pic.clientWidth>0&&
   getComputedStyle(pic).visibility==='visible'&&getComputedStyle(pic.closest('.folio-art')).opacity==='1',
   await img.elementHandle());
 }
 async function submit(page,reset){
  const dialog=page.locator('.wiki-cover-editor');
  const path=reset?resetPath:setPath;
  const [response]=await Promise.all([
   page.waitForResponse(r=>r.request().method()==='POST'&&r.url()===api+path,{timeout:16000}),
   dialog.locator('[data-cover-action=save]').click()]);
  assert.equal(response.status(),200,'Worker did not confirm the requested operation');
  const ack=await response.json();
  assert.ok(ack.ok&&ack.conditional&&ack.key===key&&(reset?ack.deleted:ack.value===proposed));
  await dialog.waitFor({state:'hidden'});
 }
 try{
  assert.equal(await publicValue()===null,true,'Existing owner illustration — skipped');
  const [editor,...guests]=await Promise.all([open('ru',true),open('ru'),open('en')]);
  await Promise.all(guests.map(page=>guest(page,null,false)));
  await editor.bringToFront();
  phase.name='verified QA session';
  await editor.keyboard.press('Control+Alt+Shift+P');
  await editor.locator('input[placeholder="Пароль администратора"]').fill(handle);
  await editor.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  const pencil=editor.locator(art+' .folio-cover-edit'),dialog=editor.locator('.wiki-cover-editor');
  await pencil.click();
  phase.name='local preview';
  await dialog.locator('input[type=file]').setInputFiles(file);
  const preview=dialog.locator('.wiki-cover-preview .folio-crop img');
  await preview.evaluate(pic=>pic.decode());
  await dialog.locator('button[data-shape="panel"]').click();
  await dialog.locator('button[data-mode="contain"]').click();
  approvedSrc=await preview.getAttribute('src');
  assert.ok(approvedSrc.startsWith('data:image/webp;base64,'));
  assert.ok(await publicValue()===null&&await readD1()===null,'Cover changed during preparation');
  phase.name='publish temporary project logo';
  try{
   await submit(editor,false);
   assert.ok(proposed&&await publicValue()===proposed,'Public Worker response differs from the submitted cover');
   phase.name='D1 and two independent public reloads';
   await Promise.all([...guests.map(p=>guest(p,proposed)),Promise.resolve().then(async()=>{
    assert.ok(await readD1()===proposed,'D1 differs from the submitted cover');
   })]);
   console.log('PASS: Pages owner UI saved the project logo. D1, public API and fresh RU desktop / EN phone guest reloads match.');
  }finally{
   if(proposed&&await publicValue()===proposed){
    phase.name='restore seal in editor';
    await pencil.click();
    await dialog.locator('[data-cover-action=reset]').click();
    await submit(editor,true);
   }
  }
  phase.name='seal readback';
  assert.deepEqual(writes,[setPath,resetPath]);
  assert.ok(await publicValue()===null&&await readD1()===null,'Seal reset not confirmed');
  await Promise.all(guests.map(p=>guest(p,null)));
  console.log('PASS: restored seal via Pages owner UI. D1 key absent, both guest reloads show the seal.');
 }catch(error){
  console.error('Cover QA stopped during '+phase.name);
  throw error;
 }finally{await Promise.allSettled(contexts.map(ctx=>ctx.close()))}
}
