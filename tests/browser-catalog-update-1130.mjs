import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createCatalogD1Fixture,importer,review,readLegacy,INITIAL,API,PASSWORD}
 from './helpers/catalog-d1-fixture.mjs';
import {relayLocalAsset} from './helpers/local-asset-relay.mjs';

// Real browser clicks -> actual Worker auth/import/publication/SQL/readback.
// Only external transport and game JSON are isolated. No production request,
// D1 binding, token, GitHub write or catalogue file modification is possible.
export async function runCatalogUpdate1130Smoke(browser,base,{sourceSnapshot=null,evidenceDirectory=null,publicGate=false}={}){
 if(!publicGate&&!sourceSnapshot)
  await runCatalogBackupStatus1131Smoke(browser,base,{evidenceDirectory});
 const ownerMonster=JSON.stringify({name:'Авторский Квеллис 1130',nameEn:'Owner Quellis 1130'});
 const ownerItem=JSON.stringify({name:'Авторская Спата 1130',nameEn:'Owner Gladius 1130'});
 const fixture=createCatalogD1Fixture({overrides:{
  'wikiedit.monster.600':ownerMonster,'itemedit.1':ownerItem,
  ...(!sourceSnapshot?{'itemedit.251':JSON.stringify({PEN:0}),
   'guideedit.book.catalog-sync.pen-summary':JSON.stringify({ru:'Нет пробития у оружия'})}:{})
 }});
 const source=structuredClone(sourceSnapshot||fixture.catalog);
 // Observed official metadata shape (13 December 2026): all other data
 // remains a bounded, reproducible fixture, not an approved source import.
 if(!sourceSnapshot){
  source.meta={baseLocale:'ru',locales:['ru','en'],branchLabels:source.meta.branchLabels};
  source.items['1'].name='Спата: источник 1130';
  source.monsters['600'].level=17;
  delete source.skills['500000001'];
  source.unison={};source.expertise={};delete source.tables.weaponPlus;
  const zone=source.tables.zoneDrops.find(row=>row.map===2001001);
  for(let n=0;n<2;n++)zone.rows.push({
   mob:13101,base:10,perMember:10,kind:'hook',items:[{i:300006,lo:0,hi:0}]
  });
 }
 const sourceReads=new Map(),apiCalls=[],errors=[];
 let changingSource=!sourceSnapshot,failReadback=true,losePublishReply=true;
 let sourceGate=null,releaseSource=null;
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async input=>{
  const url=new URL(typeof input==='string'?input:input.url);
  assert.ok(['pandorasaga-os.com','www.pandorasaga-os.com'].includes(url.hostname),
   'Worker must never send a fixture request to another service');
  const name=url.pathname.replace(/^\/gamedata\//,'').replace(/\.json$/,'');
  assert.ok(importer.files.includes(name),'Only known official source files are read');
  sourceReads.set(name,(sourceReads.get(name)||0)+1);
  if(sourceGate)await sourceGate;
  const data=structuredClone(source[name]);
  if(changingSource&&name==='items'&&sourceReads.get(name)===2)data['1'].name+=' transient';
  return new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
 };
 const context=await browser.newContext({viewport:{width:1440,height:1000},hasTouch:true});
 // Match production's secure context: crypto.randomUUID is unavailable on
 // an arbitrary HTTP test hostname, even though localhost qualifies.
 const origin=publicGate?'https://pandora-catalog-publication.test':base;
 await context.route('**/*',async route=>{
  const request=route.request(),url=request.url(),path=new URL(url).pathname;
  if(url.startsWith(origin+'/')||url.startsWith(base+'/')){
   const localURL=url.startsWith(origin+'/')?base+url.slice(origin.length):url;
   if(path.endsWith('/pandora-os-catalog-workbench.js')){
    const response=await route.fetch({url:localURL}),code=await response.text();
    // Observe callback order/counts without replacing any app operation.
    return route.fulfill({response,body:code+`\n{
     const original=window.PandoraOSCatalogWorkbench;
     window.__catalogCallbacks={commit:0,install:0};
     window.PandoraOSCatalogWorkbench=Object.freeze({...original,
      open:options=>original.open({...options,
       afterCommit:async value=>{window.__catalogCallbacks.commit++;return options.afterCommit(value)},
       afterPublish:async()=>{window.__catalogCallbacks.install++;return options.afterPublish()}
      })});
    }`});
   }
   if(publicGate&&url.startsWith(origin+'/'))return relayLocalAsset(route,localURL);
   return route.continue();
  }
  if(!url.startsWith(API+'/'))return route.abort();
  const method=request.method(),headers={
   'access-control-allow-origin':'*',
   'access-control-allow-headers':'Content-Type,Authorization',
   'access-control-allow-methods':'GET,POST,OPTIONS',
   'access-control-expose-headers':'X-PS-Catalog-Snapshot,X-PS-Catalog'};
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  apiCalls.push({path,method});
  if(failReadback&&fixture.active()!==INITIAL&&path==='/api/catalog/drops.json')
   return route.fulfill({status:503,headers,contentType:'application/json',
    body:JSON.stringify({error:'Isolated incomplete public readback'})});
  const response=await fixture.handle(new Request(url,{
   method,headers:{...request.headers(),Origin:'https://bonaqu.github.io'},
   ...(method==='GET'?{}:{body:request.postData()})
  }));
  if(path==='/api/admin/catalog/publish'&&response.ok&&losePublishReply){
   losePublishReply=false;return route.abort('failed');
  }
  return route.fulfill({status:response.status,
   headers:{...Object.fromEntries(response.headers),...headers},body:await response.text()});
 });
 const page=await context.newPage();
 const touch=await context.newCDPSession(page);
 const longPress=async target=>{
  const box=await target.boundingBox();assert.ok(box);
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{
   x:box.x+box.width/2,y:box.y+box.height/2}]});
  await page.waitForTimeout(540); // The actual owner long-press threshold is 460 ms.
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 };
 page.on('pageerror',error=>errors.push(error.message));
 const catalogWrites=()=>apiCalls.filter(row=>
  /^\/api\/admin\/catalog\/(?:initialize|batch|publish)$/.test(row.path));
 const publishCalls=()=>apiCalls.filter(row=>row.path==='/api/admin/catalog/publish');
 const check=()=>page.locator('.os-sync-main-check');
 const publish=()=>page.locator('#os-sync-copy-publishButton');
 const waitCompared=()=>page.waitForFunction(()=>
  /Сверка завершена|Изменений нет|Данные совпадают|Сверка требует внимания|Игровые значения совпадают|Comparison complete|Comparison needs review|No changes|Data matches|Game values match/.test(document.querySelector('.os-sync-status')?.textContent||'')&&
  !document.querySelector('.os-sync-main-check')?.disabled,null,{timeout:60000});
 const openPanel=async()=>{
  const toggle=page.locator('#ownerDock [data-owner-collapse]');
  if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  await page.locator('#ownerDock .owner-dock-catalog').click();
  await check().waitFor({state:'visible',timeout:30000});
 };
 const selectOnlyActualChanges=async()=>{
  const accept=dialog=>dialog.accept();page.on('dialog',accept);
  try{await page.locator('#os-sync-copy-acceptEveryButton').click();
   await page.waitForFunction(()=>document.querySelectorAll('.os-sync-record input:checked').length===3);
  }finally{page.off('dialog',accept)}
  const approval=page.locator('.os-sync-risk-approval input');
  if(await approval.isVisible())await approval.check();
  assert.equal(await page.locator('.os-sync-record').count(),3,
   'A partial export proposes only the changed item, monster and game tables');
  assert.equal(await page.locator('.os-sync-kind.removed').count(),0,
   'Missing records, fields and datasets are not selectable deletions');
  assert.equal(await publish().isDisabled(),false,
   'Selecting every actual change remains a valid, non-destructive update');
  assert.equal(catalogWrites().length,0);
 };
 try{
  await page.goto(origin+'/#wiki/monster/600',{waitUntil:'domcontentloaded'});
  // Localhost boots from its development fixture. The explicit public Retry
  // installs the real D1 fixture and owner overrides through the normal gate.
  if(!publicGate)await page.evaluate(()=>document.querySelector('#startupRetry')?.click());
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('.wiki-page')?.textContent
   .includes('Авторский Квеллис 1130'),null,{timeout:30000});
  await page.locator('.wiki-categories [data-wiki-chapter="monster"]').click();
  const wikiSearch=page.locator('.wiki-controls input[type="search"]');
  await wikiSearch.click();await wikiSearch.fill('Авторский Квеллис 1130');
  const minLevel=page.locator('[data-catalog-filter="minLevel"]');
  const maxLevel=page.locator('[data-catalog-filter="maxLevel"]');
  await minLevel.fill('16');await maxLevel.fill('20');
  assert.equal(await page.locator('.wiki-list [data-wiki-record="600"]').count(),0,
   'The previous level 15 does not match the requested 16–20 range');
  await minLevel.fill('10');
  await page.locator('.wiki-list [data-wiki-record="600"]').click();
  assert.match(await page.locator('.wiki-list [data-wiki-record="600"] .wiki-catalog-meta').innerText(),/15/);
  await page.locator('.wiki-page .wiki-monster-stats').waitFor({state:'visible',timeout:30000});
  assert.match(await page.locator('.wiki-page').innerText(),/Авторский Квеллис 1130/);
  assert.equal(await page.locator('#ownerDock').count(),0,'Guest never sees catalogue/editor controls');
  assert.equal(catalogWrites().length,0);
  const verifyUpdatedCatalogFilters=async()=>{
   assert.equal(await minLevel.inputValue(),'10','Publication keeps the selected minimum level');
   assert.equal(await maxLevel.inputValue(),'20','Publication keeps the selected maximum level');
   assert.match(await page.locator('.wiki-list [data-wiki-record="600"] .wiki-catalog-meta').innerText(),/17/,
    'The mounted row reflects the newly verified snapshot');
   await minLevel.fill('16');
   assert.equal(await page.locator('.wiki-list [data-wiki-record="600"]').count(),1,
    'The updated level 17 now matches the same 16–20 range');
   await page.locator('.wiki-list [data-wiki-record="600"]').click();
  };
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.locator('input[placeholder="Пароль администратора"]').fill(PASSWORD);
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible',timeout:15000});
  await openPanel();
  console.log('Catalogue1130 browser: authenticated owner opened the real review');

  const title=page.locator('.os-sync-intro [data-owner-copy-id="title"]');
  await title.focus();await title.press('F2');
  const draft=page.locator('.os-sync-intro .wiki-inline-input');
  await draft.fill('Несохранённый заголовок 1130');
  await check().click();
  assert.equal(await draft.innerText(),'Несохранённый заголовок 1130');
  assert.equal(await draft.evaluate(node=>document.activeElement===node),true);
  assert.equal(sourceReads.size,0,'Checking must not blur-save an active owner draft');
  assert.equal(apiCalls.filter(row=>row.path==='/api/admin/override').length,0);
  await draft.press('Escape');
  await longPress(title);
  await draft.waitFor({state:'visible'});
  await draft.press('Escape');

  if(sourceSnapshot){
   // Optional audit of separately retrieved official bytes. A live-source
   // audit is comparison-only; the test's synthetic update is the only
   // input ever permitted to reach publication below.
   await check().click();await waitCompared();
   assert.equal(sourceReads.size,17);
   for(const name of importer.files)assert.equal(sourceReads.get(name),2,name);
   assert.equal(catalogWrites().length,0);
   assert.equal(fixture.active(),INITIAL);
   assert.equal(await page.locator('.os-sync-record input:checked').count(),0);
   assert.equal(await page.locator('.os-sync-record').count(),0,
    'The real reduced export contains no changed comparable game values');
   assert.equal(await publish().isDisabled(),true,
    'An unchanged partial source cannot create a redundant publication');
   assert.equal(await page.locator('#os-sync-copy-acceptEveryButton').isDisabled(),true);
   assert.equal(await page.locator('.os-sync-filters').isVisible(),false);
   assert.match(await page.locator('.os-sync-source-evidence').innerText(),/не предлагаются к удалению/);
   assert.match(await page.locator('.os-sync-retained summary').innerText(),/Выгрузка неполная/);
   assert.equal(await page.locator('.os-sync-retained tbody tr').count(),17);
   assert.deepEqual(errors,[]);
   const notice=page.getByRole('button',{name:/^(?:OK|ОК)$/}).last();
   if(await notice.count()&&await notice.isVisible())await notice.click();
   if(evidenceDirectory)await page.locator('.modal').screenshot({path:evidenceDirectory+'/current-source-review.png'});
   console.log('Chromium1130 current-source read-only review: '+await page.locator('.os-sync-summary').innerText());
   await page.locator('.modal button.close').click();
   await page.locator('#ownerDock [data-owner-locale="en"]').click();
   await page.waitForFunction(()=>document.documentElement.lang==='en');
   await openPanel();sourceReads.clear();await check().click();await waitCompared();
   assert.equal(sourceReads.size,17);
   for(const name of importer.files)assert.equal(sourceReads.get(name),2,name+' in English');
   assert.equal(await page.locator('.os-sync-record').count(),0);
   assert.match(await page.locator('.os-sync-status').innerText(),/No changes|Data matches/);
   assert.equal(await publish().isDisabled(),true);
   assert.equal(catalogWrites().length,0);assert.equal(fixture.active(),INITIAL);
   if(evidenceDirectory)await page.locator('.modal').screenshot({path:evidenceDirectory+'/current-source-review-en.png'});
   await page.setViewportSize({width:390,height:844});
   assert.equal(await publish().isDisabled(),true);
   assert.ok(await page.locator('.os-sync-status').isVisible());
   if(evidenceDirectory)await page.screenshot({path:evidenceDirectory+'/current-source-review-mobile-en.png'});
   assert.deepEqual(errors,[]);
   console.log('Chromium1131 real official bytes RU/EN: zero gameplay changes, preserved omitted facts, desktop/mobile, zero writes');
   return;
  }

  // An unrelated single fingerprint must not bypass full stable-file
  // checking even when all declared counts are correct. Hold the first real source
  // request long enough to exercise a trusted touch gesture while busy.
  const measured=importer.inspectSource(source,readLegacy());
  source.meta.counts=measured.counts;source.meta.localeCounts=measured.localeCounts;
  source.meta.sha={'partial-fixture.csv':'0123456789abcdef'};
  sourceGate=new Promise(resolve=>{releaseSource=resolve});
  await check().click();
  await page.waitForFunction(()=>document.querySelector('.os-sync-main-check')?.disabled===true);
  await longPress(title);
  assert.equal(await draft.count(),0,'Long press must not open a draft during source refresh');
  assert.equal(apiCalls.filter(row=>row.path==='/api/admin/override').length,0);
  releaseSource();releaseSource=null;sourceGate=null;
  await page.waitForFunction(()=>
   /Сверка не завершена/.test(document.querySelector('.os-sync-status')?.textContent||''),
   null,{timeout:60000});
  assert.match(await page.locator('.os-sync-diagnostics').textContent(),/повторной проверке: items/);
  assert.equal(catalogWrites().length,0,'Changed source during the second read must abort before staging');
  assert.equal(fixture.active(),INITIAL);

  changingSource=false;delete source.meta.sha;delete source.meta.counts;
  delete source.meta.localeCounts;sourceReads.clear();
  source.items['990251']={id:990251,slot:'weapon',name:'Клинок <проверка>',W:60};
  await check().click();await waitCompared();
  console.log('Catalogue1130 browser: changing source rejected, stable reduced source compared');
  assert.equal(sourceReads.size,17);
  for(const name of importer.files)assert.equal(sourceReads.get(name),2,name+' needs two full reads');
  assert.match(await page.locator('.os-sync-source-evidence').innerText(),/одинаковые значения всех 17 файлов/);
  assert.equal(await page.locator('.os-sync-record input:checked').count(),0);
  assert.equal(catalogWrites().length,0,'Review and source comparison remain read-only');
  const zonePreview=page.locator('.os-sync-zone-preview');
  const zone=zonePreview.locator('[data-zone-map="2001001"]');
  await zone.waitFor({state:'visible'});
  assert.equal(await zone.locator('.os-sync-zone-line').count(),1);
  assert.match(await zone.innerText(),/попыток ×2/);
  assert.match(await zone.innerText(),/19%/);
  assert.match(await zone.locator('a[href="#wiki/item/300006"]').innerText(),/Снежинка/);
  assert.equal(await zone.locator('a[href="#wiki/monster/13101"]').count(),1);
  await zonePreview.getByRole('button',{name:'8 игроков'}).click();
  assert.match(await zone.innerText(),/96%/);
  const tables=page.locator('[data-game-dataset="tables"] .os-sync-record-label input');
  assert.equal(await tables.isChecked(),false,'Changing party size only previews the probability');
  const missingPen=page.locator('.os-sync-pen-notice');
  await missingPen.locator('summary').press('Enter');
  assert.match(await missingPen.locator('summary').innerText(),/Нет пробития у оружия · 14/);
  assert.equal(await missingPen.locator('li').count(),14);
  assert.doesNotMatch(await missingPen.innerText(),/№251\b/,'A saved zero is not missing');
  assert.match(await missingPen.innerText(),/№451\b/);
  await missingPen.locator('[data-owner-copy-id="penHelp"]').press('F2');
  await missingPen.locator('.wiki-inline-input').press('Escape');
  await missingPen.locator('summary').press('Enter');
  const pending=page.locator('.os-sync-source-coverage');
  await pending.locator(':scope > summary').click();
  const searchPending=pending.locator('input[type=search]');
  await searchPending.fill('990251');
  const skipped=pending.locator('.os-sync-pending-entry');
  assert.equal(await skipped.count(),1);
  assert.match(await skipped.locator('summary').innerText(),/Клинок <проверка>/);
  assert.match(await skipped.locator('summary').innerText(),/пробитие .*PEN/);
  assert.equal(await skipped.locator('code').isVisible(),false);
  await skipped.locator('summary').press('Enter');
  assert.match(await skipped.locator('code').innerText(),/incomplete-new-record/);
  await searchPending.fill('совсем другой предмет');
  assert.equal(await skipped.count(),0);
  await pending.locator(':scope > summary').click();
  assert.equal(catalogWrites().length,0);
  delete source.items['990251'];
  await selectOnlyActualChanges();
  await page.locator('#os-sync-copy-declineAllButton').click();
  await page.waitForFunction(()=>document.querySelectorAll('.os-sync-record input:checked').length===0);
  await page.locator('[data-game-dataset="items"]>summary strong').click();
  await page.locator('[data-game-dataset="monsters"]>summary strong').click();
  await page.getByRole('checkbox',{name:/Выбрать изменение Спата: источник 1130/}).check();
  await page.getByRole('checkbox',{name:/Выбрать изменение Квеллис/}).check();
  await tables.check();
  assert.equal(await publish().isDisabled(),true,'Map-wide changes require explicit acknowledgement');
  const risk=page.locator('.os-sync-risk-approval input');
  if(await risk.isVisible())await risk.check();
  await page.waitForFunction(()=>document.querySelector('#os-sync-copy-publishButton')?.disabled===false,
   null,{timeout:30000});
  let dialog=page.waitForEvent('dialog');
  await publish().click();await (await dialog).dismiss();
  assert.equal(catalogWrites().length,0,'Canceling final confirmation must write no catalog records');
  dialog=page.waitForEvent('dialog');
  await publish().click();await (await dialog).accept();
  console.log('Catalogue1130 browser: publication confirmation accepted');
  await page.waitForFunction(()=>/D1 приняла публикацию.*не пройдена|Не удалось завершить обновление/.test(
   document.querySelector('.os-sync-status')?.textContent||''),null,{timeout:90000});
  assert.equal(await page.locator('.os-sync-retry-readback').isVisible(),true);
  console.log('Catalogue1130 browser: confirmed transaction committed; failed public readback offered retry');
  const installed=fixture.active();
  assert.notEqual(installed,INITIAL);
  assert.match(await page.locator('.os-sync-status').innerText(),/D1 приняла публикацию.*не пройдена/);
  assert.deepEqual(await page.evaluate(()=>window.__catalogCallbacks),{commit:1,install:0},
   'Lost response recovery may gate once; a failed public readback must never install local data');
  assert.equal(publishCalls().length,1);
  assert.equal(fixture.backup(installed).state,'pending');
  await page.waitForFunction(snapshot=>{
   const backup=document.querySelector('.os-sync-backup-banner');
   return backup?.dataset.backupSnapshot===snapshot&&backup.dataset.backupState==='working';
  },installed,{timeout:10000});
  assert.doesNotMatch(await page.locator('.os-sync-backup-banner').textContent(),/Каталог обновлён|Catalog updated/i,
   'A committed version with incomplete public readback has its own backup state, not publication success');
  if(publicGate){
   await page.locator('#startupOverlay').waitFor({state:'visible'});
   assert.equal(await page.evaluate(()=>document.querySelector('#modalRoot').inert),true,
    'The production gate must keep the stale import modal inert');
   assert.equal(await page.evaluate(()=>document.querySelector('main').inert),true);
   assert.equal(await page.locator('#startupOverlay .os-sync-retry-readback').count(),1,
    'The read-only retry must be reachable inside the production gate');
   assert.equal(await page.locator('#startupOverlay .os-sync-retry-readback').evaluate(node=>
    Boolean(node.closest('[inert]'))),false);
   assert.equal(await page.locator('#startupOverlay .os-sync-action-edit-host').count(),0,
    'The gate must not expose an owner caption editor');
   assert.match(await page.locator('#startupCatalogPublication').innerText(),/не пройдена/);
   assert.doesNotMatch(await page.locator('#startupStatus').innerText(),/verified|проверен/i,
    'Accepted commit must not masquerade as verified public data');
   assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.wiki-monster-stat')]
    .find(row=>/Уровень/.test(row.textContent))?.querySelector('strong')?.textContent),'15',
    'Failed public readback must not replace the previously installed Wiki');
   await page.setViewportSize({width:390,height:844});
   const retryBox=await page.locator('#startupOverlay .os-sync-retry-readback').boundingBox();
   assert.ok(retryBox&&retryBox.x>=0&&retryBox.x+retryBox.width<=390&&
    retryBox.y>=0&&retryBox.y+retryBox.height<=844,
    'Failed-publication recovery must remain reachable on a phone viewport');
   if(evidenceDirectory)await page.screenshot({path:evidenceDirectory+'/failed-catalog-production-gate-mobile.png'});
   await page.setViewportSize({width:1440,height:1000});
  }
  failReadback=false;
  await page.locator('.os-sync-retry-readback').click();
  await page.waitForFunction(()=>
   /Каталог обновлён.*17\/17/.test(document.querySelector('.os-sync-status')?.textContent||''),
   null,{timeout:60000});
  assert.deepEqual(await page.evaluate(()=>window.__catalogCallbacks),{commit:1,install:1});
  assert.equal(publishCalls().length,1,'Retry readback is not a second catalog publication');
  if(evidenceDirectory)await page.screenshot({path:evidenceDirectory+
   (publicGate?'/verified-catalog-production-gate.png':'/verified-catalog-publication.png')});
  assert.equal(fixture.active(),installed);
  assert.equal(fixture.sqlite.prepare('SELECT value FROM overrides WHERE key=?').get('wikiedit.monster.600').value,ownerMonster);
  assert.equal(fixture.sqlite.prepare('SELECT value FROM overrides WHERE key=?').get('itemedit.1').value,ownerItem);
  const rawItem=await fixture.request('/api/catalog/items.json').then(response=>response.json());
  assert.equal(rawItem['1'].name,source.items['1'].name,'Source name and effective owner name stay separate');
  const retained=await fixture.request('/api/catalog/skills.json').then(response=>response.json());
  assert.deepEqual(retained['500000001'],fixture.catalog.skills['500000001'],
   'Known records omitted from the partial source survive selecting every actual change');
  const retainedTables=await fixture.request('/api/catalog/tables.json').then(response=>response.json());
  assert.deepEqual(retainedTables.zoneDrops,source.tables.zoneDrops,'Both identical rolls survive D1 publication');
  assert.deepEqual(retainedTables.weaponPlus,fixture.catalog.tables.weaponPlus);
  if(publicGate){
   assert.equal(await page.evaluate(()=>document.querySelector('main').inert),true,
    'A successful public check still requires the explicit draft-preserving reload');
   await page.locator('#startupRetry').click();
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.waitForFunction(()=>[...document.querySelectorAll('.wiki-monster-stat')]
    .some(row=>/Уровень/.test(row.textContent)&&row.querySelector('strong')?.textContent==='17'),
    null,{timeout:30000});
   assert.equal(await page.evaluate(()=>document.querySelector('main').inert),false);
   assert.match(await page.locator('.wiki-page').innerText(),/Авторский Квеллис 1130/);
   assert.match(await page.locator('.wiki-list [data-wiki-record="600"]').innerText(),/Авторский Квеллис 1130/);
   await verifyUpdatedCatalogFilters();
   assert.equal(publishCalls().length,1,'Safe reload must not repeat publication');
   assert.deepEqual(errors,[]);
   console.log('Chromium1130 production-origin gate: actual Worker + SQLite commit, stale modal inert, failed readback status and retry reachable, exactly one commit, 17/17 verification, explicit reload installs new Wiki with owner overlays');
   return;
  }
  await page.locator('.modal button.close').click();
  await page.waitForFunction(()=>[...document.querySelectorAll('.wiki-monster-stat')]
   .some(row=>/Уровень/.test(row.textContent)&&row.querySelector('strong')?.textContent==='17'),
   null,{timeout:30000});
  assert.match(await page.locator('.wiki-page').innerText(),/Авторский Квеллис 1130/);
  assert.match(await page.locator('.wiki-list [data-wiki-record="600"]').innerText(),/Авторский Квеллис 1130/,
   'An already-open Wiki list must rebuild against the new snapshot and owner overlay');
  // The left drawer overlays the catalog at some viewport heights. Use
  // its normal controls to work with the list and then reopen the drawer.
  const drawer=page.locator('#ownerDock [data-owner-collapse]');
  if(await drawer.getAttribute('aria-expanded')==='true')await drawer.click();
  await verifyUpdatedCatalogFilters();
  await drawer.click();
  await page.locator('#ownerDock [data-owner-locale="en"]').click();
  await page.waitForFunction(()=>document.querySelector('.wiki-page')?.textContent
   .includes('Owner Quellis 1130'),null,{timeout:30000});
  assert.match(await page.locator('.wiki-list [data-wiki-record="600"]').innerText(),/Owner Quellis 1130/);
  await page.locator('#ownerDock [data-owner-locale="ru"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==='ru'&&
   document.querySelector('.wiki-page')?.textContent.includes('Авторский Квеллис 1130'));

  source.items['1'].name='Спата: следующее обновление 1130';
  source.maps[4002001].name='Krampus Grounds (preview)';
  delete source['strings.en'].maps[4002001];
  sourceReads.clear();await openPanel();await check().click();await waitCompared();
  assert.equal(await page.locator('.os-sync-zone-preview').count(),0);
  assert.equal(await page.locator('.os-sync-zone-report li').count(),source.tables.zoneDrops.length,
   'A second check recognizes published map rules and does not offer repeated inserts');
  const matchedMaps=await page.locator('.os-sync-zone-report').textContent();
  assert.match(matchedMaps,/Земли Крампуса/);
  assert.doesNotMatch(matchedMaps,/Krampus Grounds|preview/i);
  await page.locator('[data-game-dataset="items"]>summary strong').click();
  await page.getByRole('checkbox',{name:/Выбрать изменение Спата: следующее обновление 1130/}).check();
  if(await risk.isVisible())await risk.check();
  await page.waitForFunction(()=>document.querySelector('#os-sync-copy-publishButton')?.disabled===false,
   null,{timeout:30000});
  const current=structuredClone(fixture.catalog);
  current.tables.zoneDrops=structuredClone(source.tables.zoneDrops);
  current.items['1'].name='Спата: источник 1130';current.monsters['600'].level=17;
  const peer='ps-browser-1130-newer';fixture.seed(peer,importer.normalize(current,readLegacy()));
  const writesBefore=catalogWrites().length;
  dialog=page.waitForEvent('dialog');await publish().click();await (await dialog).accept();
  await page.waitForFunction(()=>/D1 обновлена после проверки/.test(
   document.querySelector('.os-sync-status')?.textContent||''),null,{timeout:30000});
  assert.equal(fixture.active(),peer);
  assert.equal(catalogWrites().length,writesBefore,'Stale review stops before any staging writes');
  assert.equal(await publish().isDisabled(),true);
  await page.locator('.modal button.close').click();
  // Normal article searches and permanent owner selects are not drafts.
  // Reopening the catalog from these articles must still permit a check.
  for(const [type,id,query] of [['npc','53','кольцо'],['map','2005102','Квеллис']]){
   await page.evaluate(hash=>{location.hash=hash},'#wiki/'+type+'/'+id);
   const articleSearch=page.locator('.wiki-page .wiki-inline-search').first();
   await articleSearch.waitFor({state:'visible',timeout:30000});
   await articleSearch.fill(query);
   if(type==='npc')assert.ok(await page.locator('.wiki-page .wiki-trade-limit-select').count()>0);
   sourceReads.clear();await openPanel();await check().click();await waitCompared();
   assert.equal(sourceReads.size,17,type+' article controls must not block source comparison');
   assert.equal(catalogWrites().length,writesBefore);
   assert.equal(apiCalls.filter(row=>row.path==='/api/admin/override').length,0);
   await page.locator('.modal button.close').click();
   assert.equal(await articleSearch.innerText(),query,'Comparison keeps the article search value');
  }
  assert.deepEqual(errors,[]);
  console.log('Chromium1130 catalogue: real Worker + local SQLite, draft retained, changing reduced source rejected, 17 double reads, cancel/no writes, confirmed CAS + lost response + failed readback recovery, owner overlays, live Wiki refresh, stale review blocked');
 }catch(error){
  const state=await page.evaluate(()=>({status:document.querySelector('.os-sync-status')?.textContent,
   wiki:document.querySelector('.wiki-page')?.textContent?.slice(0,600),
   overlay:document.querySelector('#startupOverlay')?.textContent?.slice(0,600)})).catch(()=>null);
  throw new Error(error.message+'; catalogue state='+JSON.stringify(state)+
   '; active='+fixture.active()+'; recent API='+JSON.stringify(apiCalls.slice(-8))+
   '; page errors='+JSON.stringify(errors),{cause:error});
 }finally{
  releaseSource?.();
  await context.close();globalThis.fetch=originalFetch;fixture.close();
 }
}

// The icon endpoint dispatches a real remote workflow in production. Keep
// its transport local while exercising the ordinary authenticated admin UI.
async function exerciseIconPanel(page,lang,evidenceDirectory){
 const panel=page.locator('.os-sync-icons'),summary=panel.locator(':scope > summary');
 const start=panel.locator('.os-sync-icons-start'),refresh=panel.locator('.os-sync-icons-refresh');
 const state=name=>page.locator('.os-sync-icons[data-icon-state="'+name+'"]').waitFor({state:'visible'});
 const path='/api/admin/catalog/icons',ticket='abcdef0123456789abcdef0123456789';
 const reads=[],writes=[];
 let result={enabled:true,status:'success',runId:420,present:100,expected:109,missing:9};
 let lostReply=false,denied=false;
 const endpoint=API+path+'*';
 await page.route(endpoint,route=>{
  const request=route.request(),headers={
   'access-control-allow-origin':'*','access-control-allow-headers':'Content-Type,Authorization',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const reply=(value,status=200)=>route.fulfill({headers,status,json:value});
  if(!request.headers().authorization?.startsWith('Bearer '))return reply({},401);
  if(request.method()==='POST'){
   writes.push(request.postDataJSON());
   if(lostReply)return route.abort();
   return reply({queued:true,requestId:ticket});
  }
  reads.push(new URL(request.url()).search);
  if(denied)return reply({},403);
  return reply(result);
 });
 try{
  await summary.press('Enter');await state('success');
  assert.equal(await panel.locator('[data-icon-count="missing"] strong').innerText(),'9');
  assert.equal(await panel.locator('[data-icon-count="present"] strong').innerText(),'100 / 109');
  assert.equal(await start.innerText(),lang==='ru'?'Проверить и обновить иконки':'Check and update icons');
  await start.press('F2');
  const draft=panel.locator('[data-owner-text-field]');
  await draft.waitFor({state:'visible'});await draft.press('Escape');
  assert.equal(writes.length,0);
  page.once('dialog',dialog=>dialog.dismiss());
  await start.press('Enter');assert.equal(writes.length,0);
  page.once('dialog',dialog=>dialog.accept());
  await start.press('Enter');
  // A stale successful job is not evidence that the new dispatch finished.
  await state('unknown');
  assert.deepEqual(writes,[{mode:'refresh'}]);assert.deepEqual(reads,['','?requestId='+ticket]);
  assert.equal(await start.isDisabled(),true);
  result={enabled:true,status:'queued'};
  await refresh.press('Enter');await state('queued');
  assert.equal(await start.isDisabled(),true);
  result={enabled:true,status:'in_progress',runId:421};
  await refresh.press('Enter');await state('in_progress');
  assert.equal(await start.isDisabled(),true);
  result={enabled:true,status:'success',runId:421,present:105,expected:109,
   checked:109,missing:4,added:5,updated:7,failed:1,groups:{skills:3,items:1,souls:0},aliases:2};
  await refresh.press('Enter');await state('partial');
  assert.equal(await start.isEnabled(),true);
  assert.equal(await panel.locator('a').getAttribute('href'),
   'https://github.com/bonaqu/Pandora-Saga-Build-Studio/actions/runs/421');
  assert.ok(reads.slice(1).every(query=>query==='?requestId='+ticket));
  assert.equal(await panel.locator('[data-icon-count="updated"] strong').innerText(),'7');
  const breakdown=panel.locator('.os-sync-icons-breakdown');
  await breakdown.locator('summary').click();
  assert.ok((await breakdown.innerText()).includes(lang==='ru'?'Предметы 1 · Умения 3 · Души 0':'Items 1 · Skills 3 · Souls 0'));
  assert.ok((await breakdown.innerText()).includes('(2)'));
  await refresh.press('Enter');await state('partial');
  assert.equal(await breakdown.evaluate(el=>el.open),true);
  if(lang==='ru')await page.setViewportSize({width:390,height:844});
  await panel.scrollIntoViewIfNeeded();
  assert.ok(await panel.evaluate(n=>n.scrollWidth<=n.clientWidth+1),'Icon controls fit the viewport');
  if(evidenceDirectory)await page.screenshot({path:evidenceDirectory+'/icon-panel-'+lang+'.png'});
  if(lang==='ru')await page.setViewportSize({width:1366,height:900});
  lostReply=true;
  page.once('dialog',dialog=>dialog.accept());
  await start.press('Enter');await state('unknown');
  // The latest GET can still expose the previous completed workflow after
  // the new POST lost its response. A fresh read cannot acknowledge it.
  await refresh.press('Enter');await state('unknown');
  assert.equal(writes.length,2);
  denied=true;
  await refresh.press('Enter');await state('unavailable');
  assert.equal(await start.isDisabled(),true);
  await start.evaluate(node=>node.dispatchEvent(new MouseEvent('click',{bubbles:true})));
  assert.equal(writes.length,2);
  denied=false;
  result={enabled:true,status:'unavailable',runId:422};
  await refresh.press('Enter');
  await panel.locator('a[href$="/actions/runs/422"]').waitFor({state:'visible'});
  await state('unavailable');
  assert.equal(await start.isEnabled(),true);
  result={enabled:false,status:'unavailable'};
  await refresh.press('Enter');await state('unavailable');
  await panel.locator('a[href$="/workflows/catalog-icon-reconcile.yml"]').waitFor({state:'visible'});
  assert.equal(await start.isDisabled(),true);
  assert.equal(await panel.locator('a').getAttribute('href'),
   'https://github.com/bonaqu/Pandora-Saga-Build-Studio/actions/workflows/catalog-icon-reconcile.yml');
  assert.equal(writes.length,2);assert.equal(reads.at(-1),'');
  await summary.press('Enter');
 }finally{await page.unroute(endpoint)}
}

// A historical synced backup is read-only evidence about the published
// snapshot. It must never become the success result of a new comparison.
// The browser's decoder is the last check before an automated artwork PR
// can merge. Use local bytes only, including unchanged images in the manifest.
async function decodeOriginalIcons(browser){
 const page=await browser.newPage();
 try{
  const {icons}=JSON.parse(await readFile(new URL('../assets/os-icon-manifest.json',import.meta.url)));
  const paths=Object.values(icons).flatMap(group=>Object.values(group));
  for(let i=0;i<paths.length;i+=40){
   const files=await Promise.all(paths.slice(i,i+40).map(async path=>{
    assert.match(path,/^assets\/(items|skills|souls)\/icons\/[A-Za-z0-9_-]+\.webp$/);
    return [path,await readFile(new URL('../'+path,import.meta.url),'base64')];
   }));
   await page.evaluate(async batch=>{
    await Promise.all(batch.map(async ([path,data])=>{
     const image=new Image();
     image.src='data:image/webp;base64,'+data;
     try{await image.decode()}catch{throw Error('Undecodable icon '+path)}
     if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth>2048||image.naturalHeight>2048)
      throw Error('Invalid icon size '+path);
    }));
   },files);
  }
  console.log('Chromium decoded all '+paths.length+' local catalog icons');
 }finally{await page.close()}
}
export async function runCatalogBackupStatus1131Smoke(browser,base,{evidenceDirectory=null}={}){
 await decodeOriginalIcons(browser);
 const fixture=createCatalogD1Fixture(),source=structuredClone(fixture.catalog);
 fixture.sqlite.prepare("INSERT INTO catalog_backup_jobs(snapshot,state,next_attempt_at,updated_at,result_json) VALUES(?,'done',0,1,?)")
  .run(INITIAL,JSON.stringify({unchanged:true}));
 const originalFetch=globalThis.fetch,reads=new Map(),apiCalls=[],errors=[];
 globalThis.fetch=async input=>{
  const url=new URL(typeof input==='string'?input:input.url);
  assert.ok(['pandorasaga-os.com','www.pandorasaga-os.com'].includes(url.hostname));
  const name=url.pathname.replace(/^\/gamedata\//,'').replace(/\.json$/,'');
  assert.ok(importer.files.includes(name));
  reads.set(name,(reads.get(name)||0)+1);
  return new Response(JSON.stringify(source[name]),{headers:{'content-type':'application/json'}});
 };
 const gameWrites=()=>apiCalls.filter(row=>
  /^\/api\/admin\/catalog\/(?:initialize|batch|publish|github-pr)$/.test(row.path));
 try{
  for(const lang of ['ru','en']){
   source.items['1'].name=fixture.catalog.items['1'].name;
   const context=await browser.newContext({viewport:{width:1366,height:900}});
   await context.addInitScript(locale=>localStorage.setItem('ps-build-lang',locale),lang);
   await context.route('**/*',async route=>{
    const request=route.request(),url=request.url();
    if(url.startsWith(base+'/'))return route.continue();
    if(!url.startsWith(API+'/'))return route.abort();
    const path=new URL(url).pathname,method=request.method(),headers={
     'access-control-allow-origin':'*','access-control-allow-headers':'Content-Type,Authorization',
     'access-control-allow-methods':'GET,POST,OPTIONS',
     'access-control-expose-headers':'X-PS-Catalog-Snapshot,X-PS-Catalog'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    apiCalls.push({path,method});
    const response=await fixture.handle(new Request(url,{method,
     headers:{...request.headers(),Origin:'https://bonaqu.github.io'},
     ...(method==='GET'?{}:{body:request.postData()})}));
    return route.fulfill({status:response.status,
     headers:{...Object.fromEntries(response.headers),...headers},body:await response.text()});
   });
   const page=await context.newPage();
   page.on('pageerror',error=>errors.push(error.message));
   const banner=page.locator('.os-sync-backup-banner');
   const heading=page.locator('.os-sync-backup-heading');
   const open=async()=>{
    const toggle=page.locator('#ownerDock [data-owner-collapse]');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    await page.locator('#ownerDock .owner-dock-catalog').click();
    await page.locator('.os-sync-main-check').waitFor({state:'visible',timeout:20000});
    await banner.waitFor({state:'visible',timeout:15000});
   };
   const compare=async key=>{
    reads.clear();
    const started=page.waitForResponse(response=>response.url().endsWith('/api/admin/catalog/source/meta.json'));
    await page.locator('.os-sync-main-check').click();await started;
    await page.waitForFunction(()=>!document.querySelector('.os-sync-main-check')?.disabled,
     null,{timeout:60000});
    assert.equal(await page.locator('.os-sync-status [data-owner-copy-id="'+key+'"]').count(),1,
     'Unexpected comparison result: '+await page.locator('.os-sync-status').innerText()+
     '; diagnostics='+await page.locator('.os-sync-diagnostics').textContent());
    assert.equal(reads.size,17);
    for(const name of importer.files)assert.equal(reads.get(name),2,name);
    assert.equal(await page.locator('#os-sync-copy-publishButton').isDisabled(),true);
    assert.equal(await page.locator('.os-sync-record input:checked').count(),0);
    assert.equal(gameWrites().length,0,'A comparison cannot publish or request a new backup');
    assert.equal(fixture.active(),INITIAL);
   };
   try{
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
    await page.keyboard.press('Control+Alt+Shift+P');
    await page.locator('input[placeholder="Пароль администратора"]').fill(PASSWORD);
    await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
    await page.locator('#ownerDock').waitFor({state:'visible',timeout:15000});
    await open();
    if(evidenceDirectory)await page.screenshot({path:evidenceDirectory+'/backup-open-'+lang+'.png'});
    assert.ok(!apiCalls.some(row=>row.path==='/api/admin/catalog/icons'));
    await exerciseIconPanel(page,lang,evidenceDirectory);
    assert.doesNotMatch(await banner.innerText(),/каталог обновлён|catalog updated/i,
     'Opening a saved backup status cannot claim a new catalog publication');
    await compare('comparisonNoChanges');
    assert.equal(await page.locator('.os-sync-record').count(),0);
    assert.equal(await page.locator('.os-sync-status').innerText(),lang==='ru'?
     'Изменений нет. Доступные игровые значения совпадают. Обновление не требуется.':
     'No changes. The available game values match. No update is needed.');
    if(evidenceDirectory)await page.screenshot({path:evidenceDirectory+'/backup-readonly-'+lang+'.png'});
    assert.doesNotMatch(await banner.innerText(),/каталог обновлён|catalog updated/i,
     'An already-synced historical backup cannot claim this comparison published anything');
    const defaultHeading=lang==='ru'?'Резервная копия опубликованного каталога':
     'Backup of the published catalog';
    assert.equal(await heading.innerText(),defaultHeading);
    assert.equal(await banner.getAttribute('data-backup-state'),'synced');
    if(lang==='ru'){
     await page.setViewportSize({width:390,height:844});
     await banner.scrollIntoViewIfNeeded();
     const geometry=await banner.evaluate(node=>{
      const rect=node.getBoundingClientRect();return {left:rect.left,right:rect.right,
       client:node.clientWidth,scroll:node.scrollWidth};
     });
     assert.ok(geometry.left>=0&&geometry.right<=391&&geometry.scroll<=geometry.client+1,
      'The historical backup context and fact must wrap within a phone viewport: '+JSON.stringify(geometry));
     if(evidenceDirectory)await page.screenshot({path:evidenceDirectory+'/backup-readonly-mobile.png'});
     await page.setViewportSize({width:1366,height:900});
    }
    source.items['1'].name+=' · source-only change';
    await compare('comparisonFound');
    assert.ok(await page.locator('.os-sync-record').count()>0);
    assert.doesNotMatch(await banner.innerText(),/каталог обновлён|catalog updated/i);
    assert.equal((await fixture.request('/api/catalog/items.json').then(response=>response.json()))['1'].name,
     fixture.catalog.items['1'].name,'Nonzero preview leaves the actual published item intact');

    // Polling changes only the server fact. It cannot replace an owner's
    // unsaved heading, write that draft, or change the comparison outcome.
    if(lang==='ru'){
     await page.locator('.modal button.close').click();
     fixture.sqlite.prepare("UPDATE catalog_backup_jobs SET state='pending' WHERE snapshot=?").run(INITIAL);
     await open();await page.locator('.os-sync-backup-banner[data-backup-state="working"]').waitFor();
     await heading.dblclick();
     const editor=heading.locator('[data-owner-text-field]');
     await editor.fill('Незавершённое название резервной копии');
     const original=await editor.elementHandle();
     const ownerWrites=apiCalls.filter(row=>row.path==='/api/admin/override').length;
     const polled=page.waitForResponse(response=>response.url().endsWith('/api/admin/catalog/backup-status'),{timeout:15000});
     fixture.sqlite.prepare("UPDATE catalog_backup_jobs SET state='done' WHERE snapshot=?").run(INITIAL);
     await polled;await page.locator('.os-sync-backup-banner[data-backup-state="synced"]').waitFor();
     assert.equal(await original.evaluate(node=>node.isConnected),true);
     assert.equal(await editor.innerText(),'Незавершённое название резервной копии');
     assert.equal(apiCalls.filter(row=>row.path==='/api/admin/override').length,ownerWrites);
     await editor.press('Escape');await original.dispose();
    }
    const key='guideedit.book.catalog-sync.backup-published-heading';
    const value=lang==='ru'?'Копия опубликованных данных · QA':'Published data backup · QA';
    await heading.dblclick();
    const editor=heading.locator('[data-owner-text-field]');
    await editor.fill(value);
    const saved=page.waitForResponse(response=>response.url().endsWith('/api/admin/override')&&
     response.request().postDataJSON()?.key===key);
    await editor.press('Tab');assert.equal((await saved).status(),200);
    await editor.waitFor({state:'detached',timeout:15000});
    assert.equal(JSON.parse(fixture.sqlite.prepare('SELECT value FROM overrides WHERE key=?').get(key).value)[lang],value);
    assert.equal(await heading.innerText(),value);
    assert.equal(await banner.getAttribute('data-backup-state'),'synced');
    await page.locator('.modal button.close').click();
    const undone=page.waitForResponse(response=>response.url().endsWith('/api/admin/reset')&&
     response.request().postDataJSON()?.key===key);
    await page.locator('#ownerDock [data-owner-undo]').click();assert.equal((await undone).status(),200);
    assert.equal(fixture.sqlite.prepare('SELECT value FROM overrides WHERE key=?').get(key),undefined);
    await open();assert.equal(await heading.innerText(),defaultHeading);
    assert.equal(gameWrites().length,0);
    console.log('Chromium1131 '+lang+': historical backup, zero/nonzero read-only comparison, independent owner heading CAS/Undo passed');
   }finally{await context.close()}
  }
  assert.deepEqual(errors,[]);
 }finally{globalThis.fetch=originalFetch;fixture.close()}
}
