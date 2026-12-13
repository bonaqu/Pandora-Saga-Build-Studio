import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {relayLocalAsset} from './helpers/local-asset-relay.mjs';

// Real browser, real public-only startup path and mocked read-only D1.
// No requests are sent to production Worker or user accounts.
export async function runOnlineD1Required878Smoke(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const publicOrigin='http://pandora-online-required.test';
 const ctx=await browser.newContext({viewport:{width:1280,height:850}});
 let remoteUp=false,snapshot='snapshot-online-878-a',reads=0,apiWrites=0,badProgression=false,englishFails=true,quotaMode=false,quotaPaths=[],catalogPaths=[];
 const cors={'access-control-allow-origin':'*',
  'access-control-expose-headers':'X-PS-Catalog-Snapshot,X-PS-Catalog,Retry-After',
  'access-control-allow-headers':'Content-Type,Authorization',
  'access-control-allow-methods':'GET,POST,OPTIONS'};
 await ctx.addInitScript(()=>{if(!localStorage.getItem('ps-build-lang'))localStorage.setItem('ps-build-lang','ru')});
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=req.url(),method=req.method();
  if(url.startsWith(publicOrigin+'/'))return relayLocalAsset(route,base+url.slice(publicOrigin.length));
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
  if(method!=='GET'){apiWrites++;return route.fulfill({status:403,
   headers:cors,body:'{"error":"No writes in this smoke"}',
   contentType:'application/json'});}
  const path=new URL(url).pathname;
  if(path.startsWith('/api/catalog/')||path==='/api/overrides'){
   reads++;
   if(path.startsWith('/api/catalog/'))catalogPaths.push(path);
   if(quotaMode){
    quotaPaths.push(path);
    return route.fulfill({status:503,headers:{...cors,
    'retry-after':'3600'},contentType:'application/json',body:JSON.stringify({
     error:'Database temporarily unavailable',code:'D1_DAILY_QUOTA_EXCEEDED'
    })});
   }
   if(!remoteUp)return route.abort('failed');
   const name=path.startsWith('/api/catalog/')?
    path.slice('/api/catalog/'.length,-5):null;
   if(name==='stringsEn'&&englishFails){
    // Intentionally let the locale handler show its loading overlay first,
    // then fail after the session has entered a blocking D1 outage.
    await new Promise(resolve=>setTimeout(resolve,550));
    return route.abort('failed');
   }
   const body=name?readFileSync(new URL('../data/os/'+
    (name==='stringsEn'?'strings.en':name)+'.json',import.meta.url),'utf8'):
    JSON.stringify({values:badProgression?{'planner.progression.v1':'corrupt-not-json'}:{}});
   return route.fulfill({status:200,headers:{...cors,
    'access-control-expose-headers':'X-PS-Catalog-Snapshot,X-PS-Catalog',
    'x-ps-catalog':'d1','x-ps-catalog-snapshot':snapshot},
    contentType:'application/json',body});
  }
  if(path==='/api/library')return route.fulfill({status:200,headers:cors,
   contentType:'application/json',body:'{"records":[]}'});
  return route.abort();
 });
 const page=await ctx.newPage(),pageErrors=[];
 page.on('pageerror',error=>pageErrors.push(error.message));
 const blocked=()=>page.locator('#startupOverlay[data-state="error"]');
 // Keep the failing checkpoint visible in Chromium CI, without changing the gate.
 const watchedWait=async(check,arg,options,label)=>{
  const where=label||new Error().stack?.split('\n')[2]?.trim()||'unknown checkpoint';
  try{return await page.waitForFunction(check,arg,options)}
  catch(error){
   const state=await page.evaluate(()=>{
    const overlay=document.querySelector('#startupOverlay');
    return overlay?{state:overlay.dataset.state,hidden:overlay.hidden,
     finished:overlay.classList.contains('is-finished'),
     title:document.querySelector('#startupTitle')?.textContent}:null;
   }).catch(()=>null);
   throw new Error('online-d1-required-878 '+where+': '+error.message+
    '; overlay='+JSON.stringify(state)+'; remoteUp='+remoteUp+
    '; quotaMode='+quotaMode+'; recentCatalogRequests='+JSON.stringify(catalogPaths.slice(-5)),
    {cause:error});
  }
 };
 // The fade can reach visual opacity 0 before hidden=true, while native
 // inert is still correctly active. Wait for the actual modal dismissal.
 const waitReady=async(stage)=>watchedWait(()=>
  document.querySelector('#startupOverlay')?.hidden===true,
  null,{timeout:30000},stage);
 try{
  await page.goto(publicOrigin+'/',{waitUntil:'domcontentloaded'});
  await blocked().waitFor({state:'visible',timeout:20000});
  assert.equal(await page.locator('#startupArchive').count(),0);
  assert.equal(await page.locator('#startupOverlay').getAttribute('aria-modal'),'true');
  assert.equal(await page.locator('#startupOverlay').getAttribute('role'),'dialog');
  assert.equal(await page.evaluate(()=>document.querySelector('main').inert),true,
   'The editor is natively inert during failed initial D1 verification');
  assert.equal(await page.evaluate(()=>document.querySelector('header').inert),true);
  assert.equal(await page.locator('#level').evaluate(input=>{
   input.focus();return document.activeElement===input;
  }),false,'Even programmatic focus cannot escape to an inert editor');
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'startupRetry',
   'Error recovery should focus the available retry action');
  await page.evaluate(()=>{
   const button=document.createElement('button');
   button.id='onlineInertLateButton';button.textContent='Late app control';
   document.body.append(button);
  });
  await watchedWait(()=>
   document.querySelector('#onlineInertLateButton')?.inert===true,null,{timeout:4000});
  assert.equal(await page.locator('#startupRetry').count(),1);
  assert.match(await page.locator('#startupStatus').innerText(),/актуальные игровые данные/i);
  assert.match(await page.locator('#catalogStatus').textContent(),/Загружаем данные игры/,
   'No partial or unverified game data must be exposed during failed startup');
  const firstReads=reads;
  remoteUp=true;
  await page.locator('#startupRetry').click();
  await watchedWait(()=>{
   const overlay=document.querySelector('#startupOverlay');
   return overlay.classList.contains('is-finished')&&!overlay.hidden;
  },null,{timeout:30000});
  assert.equal(await page.evaluate(()=>document.querySelector('main').inert),true,
   'Fade-out must not unlock underlying controls before the overlay is hidden');
  await waitReady('initial retry');
  assert.equal(await page.evaluate(()=>document.querySelector('main').inert),false);
  assert.equal(await page.evaluate(()=>document.querySelector('header').inert),false);
  assert.equal(await page.evaluate(()=>document.querySelector('#onlineInertLateButton').inert),false,
   'A dynamically inserted control is restored after verified startup');
  assert.equal(await page.locator('#legacyBuffControls').count(),0,
   'Retired buff controls must not reappear after verified D1 recovery');
  await page.evaluate(()=>document.querySelector('#onlineInertLateButton').remove());
  assert.ok(reads>=firstReads+10,'Retry must verify all D1 datasets and authorial copy');

  // A normal Wiki visit must not download its six Hero-validated datasets a
  // second time. The remaining six must still come from the SAME D1 snapshot.
  const beforeWiki=catalogPaths.length;
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="item"]').click();
  await page.locator('#detailContent .wiki-list [data-wiki-record]').first()
   .waitFor({state:'visible',timeout:30000});
  const wikiRequests=catalogPaths.slice(beforeWiki)
   .filter(path=>!path.endsWith('/stringsEn.json'))
   .map(path=>path.split('/').at(-1)).sort();
  assert.deepEqual(wikiRequests,
   ['monsters.json','maps.json','instances.json','drops.json','trades.json','chests.json'].sort(),
   'Six verified base datasets must be reused without sacrificing six D1 Wiki requests');
  // Character is the main workbench, not a #nav tab: dismiss the Wiki dock.
  await page.locator('#dockClose').click();

  // The actual Worker quota signal must not cause three immediate D1 reads
  // per failed request or repeated automatic checks on a focused tab.
  quotaMode=true;
  const quotaCheckPaths=()=>quotaPaths.filter(p=>
   p==='/api/catalog/meta.json'||p==='/api/overrides');
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await blocked().waitFor({state:'visible',timeout:12000});
  await page.waitForTimeout(450);
  assert.deepEqual([...quotaCheckPaths()].sort(),[
   '/api/catalog/meta.json','/api/overrides'].sort(),
   'One mandatory meta and one override request, no retry flood; parallel EN prefetch is independent');
  const remaining=await page.evaluate(()=>
   window.PandoraStudioLiveRead.quotaCooldownMs());
  assert.ok(remaining>240000&&remaining<=300000,
   'The detected daily quota caps automatic polling to at most five minutes');
  await page.evaluate(()=>{
   window.dispatchEvent(new Event('focus'));
   document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(450);
  assert.deepEqual([...quotaCheckPaths()].sort(),[
   '/api/catalog/meta.json','/api/overrides'].sort(),
   'Focus and visibility must not repeat a blocked D1 checkpoint');
  quotaMode=false;
  await page.locator('#startupRetry').click();
  await waitReady('quota retry');
  assert.equal(await page.evaluate(()=>
   window.PandoraStudioLiveRead.quotaCooldownMs()),0,
   'Manual verified recovery clears the advisory limit immediately');
  assert.equal(apiWrites,0);

  // A quota discovered by another API GET while the editor is still active
  // must not postpone the next heartbeat and leave old gameplay unlocked.
  quotaMode=true;
  await page.evaluate(()=>window.PandoraStudioLiveRead.get(
   'https://ps-build-studio-cloud.bonaqu.workers.dev/api/catalog/meta.json'));
  assert.ok(await page.evaluate(()=>
   window.PandoraStudioLiveRead.quotaCooldownMs())>0);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await blocked().waitFor({state:'visible',timeout:12000});
  assert.equal(await page.evaluate(()=>document.querySelector('main').inert),true);
  quotaMode=false;
  await page.locator('#startupRetry').click();
  await waitReady('proactive quota retry');
  assert.equal(await page.evaluate(()=>
   window.PandoraStudioLiveRead.quotaCooldownMs()),0);

  // A pending English translation must NOT dismiss the D1 recovery gate
  // when it fails after the browser goes offline.
  await page.locator('#locale [data-locale="en"]').click();
  await watchedWait(()=>document.querySelector('#startupOverlay')
   ?.dataset.state==='loading',null,{timeout:10000});
  remoteUp=false;
  await page.evaluate(()=>window.dispatchEvent(new Event('offline')));
  await blocked().waitFor({state:'visible',timeout:12000});
  await page.waitForTimeout(850);
  assert.equal(await page.locator('#startupOverlay').isVisible(),true,
   'Late locale finally must not dismiss a D1 failure overlay');
  assert.equal(await page.locator('#startupOverlay').getAttribute('data-state'),'error');
  assert.equal(await page.locator('#locale [data-locale="ru"]').getAttribute('aria-pressed'),'true');
  remoteUp=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await waitReady('EN reconnect');

  // Preserve an unsaved current character through a live network failure.
  await page.locator('#level').evaluate(input=>{
   input.value='35';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await watchedWait(()=>JSON.parse(localStorage.getItem(
   'ps-build-studio.v1')||'{}').level===35,null,{timeout:10000});
  remoteUp=false;
  await page.evaluate(()=>window.dispatchEvent(new Event('offline')));
  await blocked().waitFor({state:'visible',timeout:12000});
  assert.equal(await page.evaluate(()=>document.querySelector('main').inert),true,
   'Network loss locks native focus as well as click/keydown handlers');
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'startupRetry');
  assert.match(await page.locator('#startupTitle').innerText(),/Соединение прервано/);
  assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('studio-live-blocked')),true);
  assert.match(await page.locator('#startupMicro').innerText(),/герой сохранён в браузере/);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(
   'ps-build-studio.v1')).level),35);
  await page.locator('#startupRetry').click();
  await blocked().waitFor({state:'visible'});
  assert.equal(await page.locator('#startupOverlay').isVisible(),true,
   'A failed retry must not unlock a stale character planner');

  // A verified same-snapshot reconnect should return to the same local hero.
  remoteUp=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await waitReady('hero reconnect');
  assert.equal(await page.evaluate(()=>document.querySelector('main').inert),false,
   'Recovered same D1 snapshot releases native background lock');
  assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('studio-live-blocked')),false);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(
   'ps-build-studio.v1')).level),35);
  assert.equal(await page.locator('#level').inputValue(),'35');
  assert.equal(apiWrites,0,'No offline retry should PUT a draft into D1');

  // A storage quota failure must not be treated as a successful recovery.
  // Keep the same hero in memory until a later explicit retry can persist it.
  await page.evaluate(()=>{
   window.__originalSaveForOnline878=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    if(key==='ps-build-studio.v1'||key==='ps-build-library.v1')
     throw new DOMException('Simulated quota full','QuotaExceededError');
    return window.__originalSaveForOnline878.call(this,key,value);
   };
  });
  remoteUp=false;
  await page.evaluate(()=>window.dispatchEvent(new Event('offline')));
  await blocked().waitFor({state:'visible',timeout:12000});
  assert.match(await page.locator('#startupMicro').innerText(),/Не удалось сохранить черновик/);
  remoteUp=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await watchedWait(()=>document.querySelector('#startupTitle')
   ?.textContent.includes('Не удалось сохранить изменения'),null,{timeout:15000});
  assert.equal(await page.locator('#startupOverlay').isVisible(),true,
   'Recovered D1 must not hide a failed local draft save');
  assert.match(await page.locator('#startupRetry').innerText(),/Повторить сохранение/);
  await page.evaluate(()=>{
   Storage.prototype.setItem=window.__originalSaveForOnline878;
   delete window.__originalSaveForOnline878;
  });
  await page.locator('#startupRetry').click();
  await waitReady('local quota retry');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(
   'ps-build-studio.v1')).level),35);

  // New D1 snapshot is not silently swapped underneath the active hero.
  snapshot='snapshot-online-878-b';
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await blocked().waitFor({state:'visible',timeout:12000});
  assert.match(await page.locator('#startupTitle').innerText(),/Игровые данные обновились/);
  assert.match(await page.locator('#startupRetry').innerText(),/Сохранить и перезагрузить/);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(
   'ps-build-studio.v1')).level),35);
  await Promise.all([
   page.waitForURL(url=>url.href.startsWith(publicOrigin+'/')&&
    !url.href.includes('ps-revision'),{timeout:20000}).catch(()=>{}),
   page.locator('#startupRetry').click()
  ]);
  await waitReady('snapshot update');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(
   'ps-build-studio.v1')).level),35,
   'Safe update must preserve the active unsaved current hero');
  assert.equal(await page.locator('#level').inputValue(),'35');
  assert.equal(apiWrites,0);

  // An invalid published D1 override must never mutate the stored hero.
  // Catalog loader may normalize legacy branch keys in memory, but must not
  // commit them until the final online checkpoint and overrides are accepted.
  await page.evaluate(()=>{
   const old=JSON.parse(localStorage.getItem('ps-build-studio.v1'));
   old.level=32;
   old.points={'1':5};
   localStorage.setItem('ps-build-studio.v1',JSON.stringify(old));
   // EN startup also performs catalog reconciliation before D1 overrides.
   localStorage.setItem('ps-build-lang','en');
   const marker=localStorage.getItem('ps-build-owner-scope.v1');
   if(marker){
    const key='ps-build-scope-cache.v1:'+marker;
    const backup=JSON.parse(localStorage.getItem(key)||'null');
    if(Array.isArray(backup)){
     backup[1]=JSON.stringify(old);
     localStorage.setItem(key,JSON.stringify(backup));
    }
   }
  });
  badProgression=true;
  englishFails=false;
  await page.reload({waitUntil:'domcontentloaded'});
  await blocked().waitFor({state:'visible',timeout:30000});
  const unchanged=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.equal(unchanged.level,32);
  assert.equal(unchanged.points['1'],5,
   'A rejected D1 boot must not persist tentative old-branch normalization');
  assert.equal(unchanged.points.slash,undefined);
  badProgression=false;
  await page.locator('#startupRetry').click();
  await waitReady('bad override retry');
  const verified=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.equal(verified.level,32);
  assert.equal(verified.points.slash,5,
   'After a fully confirmed catalog, legacy branch conversion may be committed');
  assert.equal(apiWrites,0);

  assert.deepEqual(pageErrors,[]);
  console.log('Chromium online gate: offline startup, D1 retry, quota recovery, safe snapshot refresh and rejected D1 draft protection passed');
 }finally{await ctx.close()}
}
