import assert from 'node:assert/strict';

// A previous paragraph CAS may finish after a locale switch and after the
// owner has opened another editor. Its acknowledgement must not remount
// Honor, blur that new draft, or submit it without the owner's Tab/Enter.
export async function runHonorPendingCopy1097Smoke(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const context=await browser.newContext({viewport:{width:1100,height:810}});
 const monthlyKey='guideedit.book.honor-view.filter-monthly';
 const overviewKey='guideedit.honor.overview';
 const originalMonthly={ru:'Месячные исходные',en:'Original monthly'};
 const originalRaw=JSON.stringify(originalMonthly);
 const values={},writes=[],errors=[],releases=[];
 let nextAcknowledgement=null;
 const holdOverviewAcknowledgement=()=>{
  let release,arrive;
  const gate={wait:new Promise(resolve=>{release=resolve}),
   arrived:new Promise(resolve=>{arrive=resolve})};
  gate.release=release;gate.arrive=arrive;
  nextAcknowledgement=gate;releases.push(release);
  return gate;
 };
 const waitUntilHeld=async gate=>{
  let deadline;
  try{
   await Promise.race([gate.arrived,new Promise((_,reject)=>{
    deadline=setTimeout(()=>reject(Error('Honor CAS did not reach its held acknowledgement')),10000);
   })]);
  }finally{clearTimeout(deadline)}
 };
 await context.route('**/*',async route=>{
  const request=route.request(),url=request.url();
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'Authorization,Content-Type',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  const reply=body=>route.fulfill({status:200,headers,
   contentType:'application/json',body:JSON.stringify(body)});
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const path=new URL(url).pathname;
  if(path==='/api/overrides')return reply({values});
  if(path==='/api/admin/login'){
   assert.equal(request.postDataJSON().password,'Correct admin password!');
   return reply({token:'a'.repeat(43),expires:Date.now()+600000});
  }
  if(path==='/api/admin/catalog/test-write')return reply({
   ok:true,readback:true,cleaned:true,overrideReadback:true,
   overrideCleaned:true,activeCatalogUnchanged:true
  });
  if(path==='/api/admin/override'){
   assert.equal(request.headers().authorization,'Bearer '+'a'.repeat(43));
   const data=request.postDataJSON();
   assert.equal(data.expectedValue,Object.hasOwn(values,data.key)?values[data.key]:null,
    'Every save and Undo must use the exact previous bilingual CAS value');
   values[data.key]=data.value;writes.push(data);
   // Deliberately hold AFTER mock persistence. Seeing values[] or the draft's
   // textContent is not evidence that the client processed the acknowledgement.
   if(data.key===overviewKey&&nextAcknowledgement){
    const gate=nextAcknowledgement;nextAcknowledgement=null;
    gate.arrive();await gate.wait;
   }
   return reply({ok:true,key:data.key,value:data.value,conditional:true});
  }
  return route.abort();
 });
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(String(error.message)));
 const saved=()=>page.waitForFunction(()=>{
  const dock=document.querySelector('#ownerDock');
  return dock?.dataset.saveState==='saved'&&
   dock.querySelector('[data-owner-undo]')?.disabled===false;
 },null,{timeout:15000});
 const setLanguage=async language=>{
  if(await page.evaluate(()=>document.documentElement.lang)!==language){
   // Use the existing keyboard locale route while the Wiki is aria-modal.
   await page.locator('#locale [data-locale="'+language+'"]').focus();
   await page.keyboard.press('Enter');
  }
  // document.lang changes before the async Wiki render has replaced its old
  // locale. Wait for this actual caption too, so F2 cannot target old nodes.
  const expected=JSON.parse(values[monthlyKey]||'{}')[language]||
   (language==='en'?'Monthly':'Месячные');
  await page.waitForFunction(({language,expected})=>
   document.documentElement.lang===language&&document.querySelector(
    '#honor-ranks .wiki-honor-filter[data-honor-filter="monthly"] .wiki-honor-filter-caption')
    ?.textContent===expected,{language,expected},{timeout:15000});
  // The first English catalog load owns a real blocking overlay. A visible
  // new caption does not yet authorize keyboard input behind that gate.
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.locator('#honor-ranks .wiki-honor-filter[data-honor-filter="monthly"]')
   .waitFor({state:'visible',timeout:15000});
 };
 const editorState=node=>{
  const selection=window.getSelection();
  return {connected:node.isConnected,text:node.textContent,
   focused:document.activeElement===node,
   editable:node.getAttribute('contenteditable'),
   anchorInside:node.contains(selection?.anchorNode),
   focusInside:node.contains(selection?.focusNode),
   anchorOffset:selection?.anchorOffset,focusOffset:selection?.focusOffset};
 };
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('dialog',{name:'Служебный вход'}).waitFor({state:'visible'});
  await page.locator('input[placeholder="Пароль администратора"]')
   .fill('Correct admin password!');
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible',timeout:15000});
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('.wiki-categories [data-wiki-chapter="honor"]').click();
  await page.waitForFunction(()=>{
   const chapter=document.querySelector('[data-wiki-chapter="honor"]');
   return chapter?.classList.contains('chosen')&&
    chapter.dataset.ownerCaptionPending!=='1'&&document.querySelector('#honor-ranks');
  },null,{timeout:15000});
  // The initial Wiki catalog load has its own one-time Honor render. Wait
  // for its real reward links before opening the first owner draft.
  await page.waitForFunction(()=>document.querySelectorAll(
   '.wiki-honor-cloak-link').length===9,null,{timeout:15000});

  // Create the bilingual starting record through the actual owner controls;
  // a localhost archive fixture need not hydrate arbitrary mocked overrides.
  for(const language of ['ru','en']){
   await setLanguage(language);
   const month=page.locator('#honor-ranks .wiki-honor-filter[data-honor-filter="monthly"]');
   await month.focus();await month.press('F2');
   const seed=page.locator(
    '#honor-ranks .wiki-honor-filter-edit-host[data-owner-copy-id="filterMonthly"] [contenteditable]');
   await seed.fill(originalMonthly[language]);await seed.press('Tab');
   await seed.waitFor({state:'detached',timeout:15000});await saved();
  }
  assert.equal(values[monthlyKey],originalRaw);

  for(const [from,to,introText,draft] of [
   ['en','ru','Pending English PvP introduction · QA.','Месячные титулы QA'],
   ['ru','en','Ожидающее подтверждения описание PvP · QA.','Monthly titles QA']
  ]){
   await setLanguage(from);
   const beforeOverview=values[overviewKey]??null;
   const intro=page.locator(
    '#honor-victories .wiki-honor-field-edit-row p.wiki-honor-copy').first();
   await intro.dblclick();
   const introEditor=page.locator(
    '#honor-victories .wiki-honor-field-edit-row [contenteditable]').first();
   await introEditor.fill(introText);
   const held=holdOverviewAcknowledgement();
   const submitted=page.waitForRequest(request=>
    request.url()===api+'/api/admin/override'&&
    request.postDataJSON()?.key===overviewKey);
   await introEditor.press('Tab');await submitted;await waitUntilHeld(held);
   assert.equal(await introEditor.getAttribute('contenteditable'),'false');
   assert.equal(await introEditor.locator('..').getAttribute('aria-busy'),'true');
   const introField=from==='en'?'pvpIntroEn':'pvpIntroRu';
   assert.equal(JSON.parse(values[overviewKey])[introField],introText);
   assert.equal(writes.at(-1).expectedValue,beforeOverview);

   await setLanguage(to);
   const month=page.locator('#honor-ranks .wiki-honor-filter[data-honor-filter="monthly"]');
   const button=await month.elementHandle();
   const count=await month.locator('.wiki-honor-filter-count').textContent();
   const chosen=await month.getAttribute('aria-pressed');
   const initialWrites=writes.filter(row=>row.key===monthlyKey).length;
   await month.focus();await month.press('F2');
   const monthEditor=page.locator(
    '#honor-ranks .wiki-honor-filter-edit-host[data-owner-copy-id="filterMonthly"] [contenteditable]');
   await monthEditor.waitFor({state:'visible'});
   await monthEditor.fill(draft);
   await page.keyboard.press('Home');await page.keyboard.press('Shift+ArrowRight');
   const control=await monthEditor.elementHandle();
   const before=await control.evaluate(editorState);
   assert.equal(before.focused,true);
   assert.equal(before.anchorInside&&before.focusInside,true);
   assert.notEqual(before.anchorOffset,before.focusOffset,
    'The regression must preserve an actual selection, not just a collapsed caret');
   held.release();await saved();
   assert.deepEqual(await control.evaluate(editorState),before,
    'A previous Honor acknowledgement must preserve the new editor node, draft, selection and focus');
   assert.equal(writes.filter(row=>row.key===monthlyKey).length,initialWrites,
    'A different record acknowledgement must not auto-submit the current monthly draft');
   assert.equal(values[monthlyKey],originalRaw);
   assert.equal(await button.evaluate(node=>node.isConnected),true);

   // Only the owner's actual Tab may submit this draft. Keep native input,
   // the exact bilingual CAS payload and focus restoration as separate checks.
   await monthEditor.press('Tab');
   await monthEditor.waitFor({state:'detached',timeout:15000});await saved();
   const committed=JSON.stringify({...originalMonthly,[to]:draft});
   const monthlyWrites=writes.filter(row=>row.key===monthlyKey);
   assert.equal(monthlyWrites.length,initialWrites+1);
   assert.equal(monthlyWrites.at(-1).expectedValue,originalRaw);
   assert.equal(monthlyWrites.at(-1).value,committed);
   assert.equal(values[monthlyKey],committed);
   assert.equal(await month.locator('.wiki-honor-filter-caption').textContent(),draft);
   assert.equal(await month.locator('.wiki-honor-filter-count').textContent(),count);
   assert.equal(await month.getAttribute('aria-pressed'),chosen);
   assert.equal(await button.evaluate(node=>node.isConnected&&document.activeElement===node),true,
    'Successful monthly CAS must restore focus to the same native filter button');

   const dock=page.locator('#ownerDock');
   if(await dock.evaluate(node=>node.classList.contains('owner-dock-collapsed')))
    await dock.locator('[data-owner-collapse]').click();
   const undoSubmitted=page.waitForRequest(request=>{
    if(request.url()!==api+'/api/admin/override')return false;
    const data=request.postDataJSON();
    return data?.key===monthlyKey&&data.value===originalRaw&&data.expectedValue===committed;
   });
   await dock.locator('[data-owner-undo]').click();await undoSubmitted;
   await page.waitForFunction(expected=>document.querySelector(
    '#honor-ranks .wiki-honor-filter[data-honor-filter="monthly"] .wiki-honor-filter-caption')
    ?.textContent===expected,originalMonthly[to],{timeout:15000});
   await saved();
   assert.equal(values[monthlyKey],originalRaw);
   const undone=writes.filter(row=>row.key===monthlyKey);
   assert.equal(undone.length,initialWrites+2);
   assert.equal(undone.at(-1).expectedValue,committed);
   assert.equal(undone.at(-1).value,originalRaw);
   assert.equal(await month.locator('.wiki-honor-filter-caption').textContent(),originalMonthly[to]);
   assert.equal(await month.locator('.wiki-honor-filter-count').textContent(),count);
   assert.equal(await button.evaluate(node=>node.isConnected),true);
   await control.dispose();await button.dispose();
  }
  assert.deepEqual(errors,[]);
  console.log('Chromium 1097: held Honor CAS preserves RU/EN draft, node, selection and focus; explicit Tab saves once; bilingual Undo intact');
 }finally{
  for(const release of releases)release();
  await context.close();
 }
}
