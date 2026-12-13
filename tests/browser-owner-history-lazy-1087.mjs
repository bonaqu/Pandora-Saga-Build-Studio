import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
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
 let failedFirst=true,overrideReads=0,englishAvailable=false,holdEnglishFailure=false;
 let releaseEnglishFailure;
 const delayedEnglishFailure=new Promise(resolve=>{releaseEnglishFailure=resolve});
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
   if(name==='stringsEn'&&!englishAvailable){
    if(holdEnglishFailure)await delayedEnglishFailure;
    return reply({error:'English source temporarily unavailable'},404);
   }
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
  assert.equal(await page.locator('#ownerDock [data-owner-locale]').count(),2,
   'Verified owner drawer provides its own compact RU/EN language controls');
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
  await page.keyboard.press('Escape');
  await page.locator('.owner-manager').waitFor({state:'hidden',timeout:10000});
  await page.locator('#ownerDock .owner-dock-primary').click();
  await page.locator('.wiki-home').waitFor({state:'visible'});
  // The drawer can remain open while reading. Collapse it only to choose
  // the source article with a physical click, then keep it open for RU/EN.
  await handle.click();
  await page.locator('.wiki-categories [data-wiki-chapter="item"]').click();
  await page.locator('.wiki-list [data-wiki-record]').first().waitFor({state:'visible'});
  const wikiSearch=page.locator('.wiki-search-row input[type="search"]');
  await wikiSearch.fill('Огненный');
  const chosen=page.locator('.wiki-list [data-wiki-record="1862"]');
  await chosen.waitFor({state:'visible'});
  await chosen.click();
  await page.locator('.wiki-page [data-edit-key="item.1862"]').waitFor({state:'visible'});
  await handle.click();
  const ownerLanguage=page.locator('#ownerLanguage');
  const ownerRu=page.locator('#ownerDock [data-owner-locale="ru"]');
  const ownerEn=page.locator('#ownerDock [data-owner-locale="en"]');
  assert.equal(await ownerRu.getAttribute('aria-pressed'),'true');
  assert.equal(await ownerEn.getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('#detailPanel').getAttribute('aria-owns'),
   'ownerLanguage ownerDockToggle');
  const sourcePosition=await page.evaluate(()=>{
   const detail=document.querySelector('#detailContent'),list=detail.querySelector('.wiki-list'),
    article=detail.querySelector('.wiki-page');
   detail.scrollTop=90;list.scrollTop=160;article.scrollTop=140;
   return {hash:location.hash,historyLength:history.length,historyState:history.state,
    inner:detail.scrollTop,browse:list.scrollTop,article:article.scrollTop,
    draft:localStorage.getItem('ps-build-studio.v1'),
    search:detail.querySelector('input[type="search"]').value};
  });
  assert.ok(sourcePosition.browse>0||sourcePosition.article>0||sourcePosition.inner>0,
   'The regression starts at a genuinely scrolled reader position');
  // Scroll persistence is coalesced. Capture the settled entry before
  // language work so its own delayed save is not mistaken for navigation.
  await page.waitForFunction(position=>{
   const saved=history.state?.psWikiPosition;
   return saved&&saved.inner===position.inner&&saved.browse===position.browse&&
    saved.article===position.article;
  },sourcePosition);
  sourcePosition.historyState=await page.evaluate(()=>history.state);
  holdEnglishFailure=true;
  await ownerEn.click();
  await page.waitForFunction(()=>document.querySelector('#ownerLanguage')?.getAttribute('aria-busy')==='true');
  assert.equal(await page.locator('#ownerDock').evaluate(node=>node.inert),true,
   'The EN loading gate keeps the owner drawer inert');
  assert.equal(await ownerEn.isEnabled(),false,'Repeated language actions wait for one request');
  releaseEnglishFailure();
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:15000});
  await page.waitForFunction(()=>/Не удалось загрузить английские описания/.test(
   document.querySelector('#studioToast')?.textContent||''));
  assert.equal(await ownerRu.getAttribute('aria-pressed'),'true','Failed EN load retains RU');
  assert.equal(await ownerEn.isEnabled(),true,'Failed EN load exposes a usable retry');
  assert.equal(await ownerEn.evaluate(node=>document.activeElement===node),true,
   'Failed asynchronous EN loading restores focus to its initiating button');
  englishAvailable=true;
  await ownerEn.focus();await page.keyboard.press('Space');
  await page.waitForFunction(()=>document.querySelector('#ownerDock [data-owner-locale="en"]')
   ?.getAttribute('aria-pressed')==='true');
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:15000});
  assert.equal(await ownerEn.evaluate(node=>document.activeElement===node),true,
   'Space-triggered EN loading restores focus to the same owner button');
  await page.waitForFunction(position=>{
   const detail=document.querySelector('#detailContent');
   return detail&&Math.abs(detail.scrollTop-position.inner)<=1&&
    Math.abs((detail.querySelector('.wiki-list')?.scrollTop||0)-position.browse)<=1&&
    Math.abs((detail.querySelector('.wiki-page')?.scrollTop||0)-position.article)<=1;
  },sourcePosition);
  assert.equal(await wikiSearch.inputValue(),sourcePosition.search);
  assert.equal(await page.locator('.wiki-list [data-wiki-record="1862"]').getAttribute('aria-current'),'page');
  assert.equal(await handle.getAttribute('aria-expanded'),'true');
  assert.equal(await page.locator('#detailPanel').evaluate(node=>node.classList.contains('is-open')),true);
  assert.deepEqual(await page.evaluate(()=>({hash:location.hash,length:history.length,state:history.state})),
   {hash:sourcePosition.hash,length:sourcePosition.historyLength,state:sourcePosition.historyState},
   'Language changes retain the exact Encyclopedia history entry');
  assert.equal(await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1')),sourcePosition.draft,
   'Changing the UI language does not rewrite the current hero');
  assert.equal(await page.locator('#locale [data-locale="en"]').getAttribute('aria-pressed'),'true');
  // The companion is keyboard reachable from the still-open workbench;
  // it does not put all privileged drawer operations into that focus trap.
  await ownerRu.focus();await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(()=>document.querySelector('#detailPanel').contains(document.activeElement)),true);
  await page.keyboard.press('Tab');
  assert.equal(await ownerRu.evaluate(node=>document.activeElement===node),true);
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelector('#ownerDock [data-owner-locale="ru"]')
   ?.getAttribute('aria-pressed')==='true');
  assert.equal(await ownerRu.evaluate(node=>document.activeElement===node),true,
   'Enter-triggered cached language change retains keyboard focus');
  await page.locator('.wiki-page [data-edit-key="item.1862"]').waitFor({state:'visible'});
  // A real contenteditable field must retain DOM identity, focus and bytes.
  // Pointerdown on RU/EN must not trigger its native blur/CAS save.
  const caption=page.locator('.wiki-page [data-edit-key="item.1862"]');
  await caption.evaluate(node=>node.scrollIntoView({block:'center'}));
  await caption.dblclick();
  const draftField=caption.locator('.wiki-inline-input');
  await draftField.fill('Несохранённый RU черновик');
  const editing=await draftField.elementHandle();
  const beforeGuardWrites=writes.length;
  await ownerEn.click();
  assert.equal(await editing.evaluate(node=>node.isConnected&&document.activeElement===node),true);
  assert.equal(await draftField.textContent(),'Несохранённый RU черновик');
  assert.equal(await ownerRu.getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('#studioToast').innerText(),/сохрани или отмени открытую правку/);
  assert.equal(writes.length,beforeGuardWrites,'Guarded language click must not send an owner POST');
  await draftField.press('Escape');
  assert.equal(await caption.locator('.wiki-inline-input').count(),0);
  await page.locator('#studioToast .studio-toast-ok').click();
  const screenshots=process.env.PS_OWNER_LANGUAGE_SCREENSHOTS;
  if(screenshots){mkdirSync(screenshots,{recursive:true});
   await page.screenshot({path:screenshots+'/owner-language-desktop.png'});
  }
  await page.setViewportSize({width:390,height:844});
  const compact=await ownerLanguage.evaluate(node=>{
   const group=node.getBoundingClientRect(),dock=node.closest('#ownerDock').getBoundingClientRect(),
    title=node.closest('.owner-dock-head').querySelector('.owner-dock-title').getBoundingClientRect(),
    handle=document.querySelector('#ownerDockToggle').getBoundingClientRect();
   return {inside:group.left>=dock.left&&group.right<=dock.right&&group.top>=dock.top&&group.bottom<=dock.bottom,
    width:group.width,height:group.height,viewport:group.right<=innerWidth,
    overlapsHandle:group.left<handle.right&&group.right>handle.left&&group.top<handle.bottom&&group.bottom>handle.top,
    titleFits:title.right<=handle.left};
  });
  assert.equal(compact.inside&&compact.viewport&&compact.titleFits,true);
  assert.equal(compact.overlapsHandle,false);
  assert.ok(compact.width<=90&&compact.height<=34,'Owner language control remains compact at 390px');
  if(screenshots)await page.screenshot({path:screenshots+'/owner-language-narrow.png'});
  await handle.click();
  await wikiSearch.fill('щит');
  await page.waitForFunction(()=>document.querySelector('.wiki-list')?.textContent?.includes('щит')&&
   !document.querySelector('.wiki-list [aria-current="page"]'));
  const listBefore=await page.evaluate(()=>{
   const list=document.querySelector('.wiki-list');list.scrollTop=70;
   return {scroll:list.scrollTop,count:list.querySelectorAll('[data-wiki-record]').length,
    hash:location.hash,historyLength:history.length};
  });
  await handle.click();
  await ownerEn.click();
  await page.waitForFunction(()=>document.querySelector('#ownerLanguage')?.getAttribute('aria-busy')==='false'&&
   document.querySelector('#ownerDock [data-owner-locale="en"]')?.getAttribute('aria-pressed')==='true');
  assert.equal(await wikiSearch.inputValue(),'щит','List-only query survives a language change');
  assert.equal(await page.locator('.wiki-list [aria-current="page"]').count(),0,
   'A language switch cannot resurrect the previously selected article');
  assert.equal(await page.locator('.wiki-list [data-wiki-record]').count(),listBefore.count);
  await page.waitForFunction(position=>Math.abs(document.querySelector('.wiki-list').scrollTop-position)<=1,
   listBefore.scroll);
  assert.deepEqual(await page.evaluate(()=>({hash:location.hash,historyLength:history.length})),
   {hash:listBefore.hash,historyLength:listBefore.historyLength});
  await ownerRu.click();
  await page.waitForFunction(()=>document.querySelector('#ownerLanguage')?.getAttribute('aria-busy')==='false'&&
   document.querySelector('#ownerDock [data-owner-locale="ru"]')?.getAttribute('aria-pressed')==='true');
  // A blocking account dialog must not expose the new companion as a way
  // around its trap. The existing public modal remains fully in charge.
  await page.evaluate(()=>{location.hash='#b/A1234567890'});
  const account=page.getByRole('dialog',{name:'Вход для открытия билда'});
  await account.waitFor({state:'visible'});
  const last=account.getByRole('button',{name:'Регистрация',exact:true});
  await last.focus();await page.keyboard.press('Tab');
  assert.equal(await account.evaluate(node=>node.contains(document.activeElement)),true);
  assert.equal(await page.locator('#ownerDock').evaluate(node=>getComputedStyle(node).pointerEvents),'none');
  await ownerEn.evaluate(node=>node.click());
  assert.equal(await ownerRu.getAttribute('aria-pressed'),'true',
   'Even a programmatic owner locale click cannot bypass the account modal');
  await page.keyboard.press('Escape');
  await account.waitFor({state:'hidden'});
  assert.deepEqual(writes,[],'History opening must not mutate D1');
  assert.deepEqual(errors,[],'Unexpected browser script error');
  console.log('Chromium 1087: guest zero owner JS, login then failed GET, retry, history, cached reopen, zero writes');
  console.log('Chromium 1127: owner RU/EN, Wiki context/scroll, EN failure/retry, draft guard, keyboard, narrow layout, blocking dialog, zero POST');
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
