import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {relayLocalAsset} from './helpers/local-asset-relay.mjs';

// Real Chromium on a virtual public hostname, where archive fallback is
// disabled. Every D1 endpoint is an in-memory read-only fixture; no real
// Cloudflare, login, owner write, or production request can escape.
export async function runBootCriticalPath1084Smoke(browser,base){
 const origin='http://pandora-public-boot-1084.test';
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const cors={
  'access-control-allow-origin':'*',
  'access-control-allow-headers':'Content-Type,Authorization',
  'access-control-allow-methods':'GET,POST,OPTIONS',
  'access-control-expose-headers':'X-PS-Catalog-Snapshot,X-PS-Catalog'
 };
 const datasets=new Set(['meta','classes','skills','items','souls',
  'racialPassives','unison','tables','itemForth']);
 let labelStartedAt=null,lastBaseDatasetAt=null,datasetResponses=0,
  ownerReads=0,firstOwnerAt=null,secondOwnerAt=null,writes=0,appInstrumented=false;
 const ownerCopy={'guideedit.book.ui.label.workbench-title-character':JSON.stringify({ru:'Проверенный заголовок',en:'Verified heading'})};
 const errors=[];
 const ctx=await browser.newContext({viewport:{width:1366,height:850}});
 await ctx.addInitScript(()=>localStorage.setItem('ps-build-lang','ru'));
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=req.url(),method=req.method();
  if(url.startsWith(origin+'/')){
   const path=new URL(url).pathname;
   if(path==='/data/localization/remaked-skill-identity.v1.json'){
    labelStartedAt=performance.now();
    // Require the independent skill-label read to overlap the core
    // catalog. A 350ms artificial delay makes serial reads measurable.
    await new Promise(resolve=>setTimeout(resolve,350));
   }
   if(path==='/pandora-studio-app.js'){
    const response=await route.fetch({url:base+url.slice(origin.length)});
    const source=await response.text();
    const beforeRender='function render(){state.gender=';
    const catalogApply='applyGameLocale({redraw:commit||archive,persistReconciled:commit});';
    const beforeOwner='installStartupOverrides(outcome.values);';
    const finalApply='applyGameLocale({persistReconciled:false});\n  refreshVisibleWikiLabels();';
    assert.equal(source.split(beforeRender).length,2);
    assert.equal(source.split(catalogApply).length,2);
    assert.equal(source.split(beforeOwner).length,2);
    assert.equal(source.split(finalApply).length,2);
    // The global app paints its inert skeleton once before network startup
    // and may repaint independently when icons arrive. Only count the
    // precise synchronous catalog-apply stage, not those unrelated renders.
    const instrumented=source.replace(beforeRender,
     'function render(){window.__psBootRenderCalls=(window.__psBootRenderCalls||0)+1;state.gender=')
     .replace(catalogApply,
      'const beforeCatalogRender=window.__psBootRenderCalls||0;'+catalogApply+
      'window.__psBootCatalogPassRenders=(window.__psBootRenderCalls||0)-beforeCatalogRender;')
     .replace(beforeOwner,
      'const beforeOwnerRender=window.__psBootRenderCalls||0;'+beforeOwner+
      'window.__psBootOwnerPass=true;window.__psBootOwnerPassRenders=(window.__psBootRenderCalls||0)-beforeOwnerRender;')
     .replace(finalApply,
      'const beforeFinalRender=window.__psBootRenderCalls||0;'+finalApply+
      'window.__psBootFinalPassRenders=(window.__psBootRenderCalls||0)-beforeFinalRender;');
    appInstrumented=true;
    return route.fulfill({response,body:instrumented,
     contentType:'text/javascript; charset=utf-8'});
   }
   return relayLocalAsset(route,base+url.slice(origin.length));
  }
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
  if(method!=='GET'){
   writes++;return route.fulfill({status:403,headers:cors,
    contentType:'application/json',body:'{"error":"read-only test"}'});
  }
  const path=new URL(url).pathname;
  const reply=(value,status=200,extra={})=>route.fulfill({status,
   headers:{...cors,...extra},contentType:'application/json',
   body:JSON.stringify(value)});
  if(path==='/api/editorial-defaults')return reply({error:'not available'},404);
  if(path==='/api/overrides'){
   ownerReads++;
   if(ownerReads===1)firstOwnerAt=performance.now();
   if(ownerReads===2)secondOwnerAt=performance.now();
   // Hold both reads long enough to make sequencing observable, without
   // comparing wall-clock thresholds across heterogeneous CI runners.
   await new Promise(resolve=>setTimeout(resolve,200));
   return reply({values:ownerCopy});
  }
  if(path.startsWith('/api/catalog/')&&path.endsWith('.json')){
   const name=path.slice('/api/catalog/'.length,-5);
   if(datasets.has(name)){
    await new Promise(resolve=>setTimeout(resolve,125));
    datasetResponses++;
    if(datasetResponses===datasets.size)lastBaseDatasetAt=performance.now();
   }
   const disk=name==='stringsEn'?'strings.en':name;
   let body;
   try{body=readFileSync(new URL('../data/os/'+disk+'.json',import.meta.url),'utf8')}
   catch{return reply({error:'missing fixture'},404)}
   return route.fulfill({status:200,headers:{...cors,
    'x-ps-catalog':'d1','x-ps-catalog-snapshot':'qa-boot-1084'},
    contentType:'application/json',body});
  }
  if(path==='/api/account/me')return reply({error:'Sign in required'},401);
  if(path==='/api/library')return reply({records:[]});
  return reply({error:'not found'},404);
 });
 const page=await ctx.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 try{
  await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:45000});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:35000});
  const state=await page.evaluate(()=>({
   renderCalls:window.__psBootRenderCalls||0,
   catalogPassRenders:window.__psBootCatalogPassRenders,
   ownerPass:window.__psBootOwnerPass===true,
   ownerPassRenders:window.__psBootOwnerPassRenders,
   finalPassRenders:window.__psBootFinalPassRenders,
   copy:window.PandoraUILocale.text('workbenchTitleCharacter','ru'),
   level:document.querySelector('#levelOut')?.textContent?.trim(),
   races:document.querySelector('#raceGrid')?.children.length||0,
   gate:typeof window.PandoraStudioOnlineGate?.inspect==='function',
   mainInert:document.querySelector('main')?.inert===true
  }));
  assert.equal(appInstrumented,true,'Real app source was not instrumented');
  assert.equal(state.catalogPassRenders,0,
   'Tentative public catalog pass must not cause another full editor render');
  assert.ok(state.renderCalls>=2,
   'Inert shell plus final owner/catalog render should both occur');
  assert.equal(state.ownerPass,true,'D1 owner override stage was skipped');
  assert.equal(state.ownerPassRenders,0,'Tentative override install must not render the hero');
  assert.equal(state.finalPassRenders,1,'Final accepted pass must render exactly once');
  assert.equal(state.copy,'Проверенный заголовок','Verified owner copy must reach the final UI');
  assert.equal(state.gate,true,'Mandatory online-only D1 gate missing');
  assert.equal(state.mainInert,false,'Verified editor did not unlock');
  assert.equal(state.level,'1');
  assert.ok(state.races>0);
  assert.ok(ownerReads>=2,'Owner overrides and final snapshot check both required');
  assert.ok(firstOwnerAt!==null&&lastBaseDatasetAt!==null&&firstOwnerAt<lastBaseDatasetAt,
   'Initial owner copy must overlap the mandatory catalog');
  assert.ok(secondOwnerAt!==null&&secondOwnerAt>=lastBaseDatasetAt,
   'The independent final copy read must follow the base catalog');
  assert.ok(datasetResponses>=datasets.size,'Mandatory nine D1 datasets not verified');
  assert.ok(labelStartedAt!==null&&lastBaseDatasetAt!==null&&
   labelStartedAt<lastBaseDatasetAt,
   'Skill identity should begin before the nine D1 catalog responses finish');
  assert.equal(writes,0,'Startup may never POST to D1');
  assert.deepEqual(errors,[]);
  console.log('Chromium 1084/1117: concurrent skills and owner copy, zero tentative full renders, one final pass and checkpoint passed');
 }finally{await ctx.close()}
}