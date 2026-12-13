import assert from 'node:assert/strict';

export async function runOwnerRacialPath648Smoke(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const values={
  // Corrupted/old D1 editorial captions must never impersonate game counts.
  'guideedit.book.origin.class-count':JSON.stringify({
   ru:'999 классов',en:'999 classes'
  }),
  'guideedit.book.ui.label.class-count':JSON.stringify({
   ru:'999 профессий',en:'999 jobs'
  })
 },writes=[],resets=[],errors=[];
 let delayOriginSave=false,resumeOriginSave=null;
 const context=await browser.newContext({viewport:{width:1365,height:850}});
 await context.addInitScript(()=>{
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:1,gender:0,job:2,level:45,points:{},mastery:{}
  }));
 });
 await context.route('**/*',async route=>{
  const request=route.request(),url=request.url();
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'Authorization,Content-Type',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  const json=(data,status=200)=>route.fulfill({status,headers,
   contentType:'application/json',body:JSON.stringify(data)});
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const path=new URL(url).pathname;
  if(path==='/api/overrides')return json({values});
  if(path==='/api/admin/login')return json({token:'a'.repeat(43),expires:Date.now()+600000});
  if(path==='/api/admin/catalog/test-write')return json({ok:true,readback:true,cleaned:true,
   overrideReadback:true,overrideCleaned:true,activeCatalogUnchanged:true});
  if(path==='/api/admin/reset'){
   const data=request.postDataJSON();
   assert.equal(request.headers().authorization,'Bearer '+'a'.repeat(43));
   assert.equal(data.expectedValue,Object.hasOwn(values,data.key)?values[data.key]:null);
   resets.push(data);delete values[data.key];
   return json({ok:true,key:data.key,deleted:true,conditional:true});
  }
  if(path==='/api/admin/override'){
   const data=request.postDataJSON();
   assert.equal(request.headers().authorization,'Bearer '+'a'.repeat(43));
   assert.equal(data.expectedValue,Object.hasOwn(values,data.key)?values[data.key]:null);
   writes.push(data);
   if(delayOriginSave&&data.key==='guideedit.book.origin.summary-level-suffix'){
    delayOriginSave=false;
    await new Promise(resolve=>{resumeOriginSave=resolve});
   }
   if(data.value==null)delete values[data.key];else values[data.key]=data.value;
   return json({ok:true,key:data.key,value:data.value,conditional:true});
  }
  return route.abort();
 });
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 // Inline copy changes the visible label optimistically before its D1-style
 // mock request resolves. Verify persistence AFTER the write, not just the DOM.
 const savedOverride=async(key,expected)=>{
  for(let attempt=0;attempt<120;attempt++){
   const value=values[key];
   if(typeof value==='string'){
    try{if(JSON.stringify(JSON.parse(value))===JSON.stringify(expected))return}
    catch{}
   }
   await page.waitForTimeout(50);
  }
  assert.deepEqual(JSON.parse(values[key]),expected,
   'Edited text did not persist in the mocked D1 override');
 };
 const openEditableTrack=async()=>{
  // The rail legend is rendered only inside an OPEN branch. A selected
  // chapter alone is insufficient: search source-enabled branches without
  // changing invested points or mastery.
  const groups=page.locator('.right .game-tree-group');
  const total=await groups.count();
  for(let i=0;i<total;i++){
   const group=groups.nth(i),head=group.locator('.game-tree-head').first();
   if(await head.getAttribute('aria-expanded')!=='true'){
    await head.click({position:{x:4,y:4}});
    await page.waitForFunction(index=>{
     const button=document.querySelectorAll('.right .game-tree-head')[index];
     return button?.getAttribute('aria-expanded')==='true';
    },i,{timeout:12000});
   }
   const branch=group.locator('.branch-row[data-path-branch]:not([disabled])').first();
   if(!await branch.count())continue;
   if(await branch.getAttribute('aria-expanded')!=='true')
    await branch.click();
   await page.locator('#pathGrowthPage .path-limit-copy').first()
    .waitFor({state:'visible',timeout:12000});
   return;
  }
  throw Error('No editable class branch to exercise a live point-cap caption');
 };
 const openSpecial=async()=>{
  const expand=page.locator('.right [data-path-group="special"]');
  await expand.waitFor({state:'visible'});
  if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
  await page.locator('.right .path-racial-owner-row').waitFor({state:'visible'});
 };
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  // Wait until the mandatory D1 modal actually releases native inert.
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('.right [data-path-group="special"]')&&
   document.querySelector('#catalogStatus')?.textContent?.includes('предметов'),
   null,{timeout:25000});
  // A normal visitor cannot edit the disabled race branch.
  const playerRace=page.locator('.right [data-path-group="special"]');
  await playerRace.click();
  assert.equal(await page.locator('.right .path-racial-pencil').count(),0);
  const ordinary=page.locator('.right .path-racial-unavailable');
  assert.equal(await ordinary.isDisabled(),true);
  assert.equal((await ordinary.locator('strong').innerText()).trim(),'Расовые');
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('dialog',{name:'Служебный вход'}).waitFor({state:'visible'});
  await page.locator('input[placeholder="Пароль администратора"]')
   .fill('Correct admin password!');
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible'});
  // The dock may start collapsed; an unconditional toggle would expand it
  // across the Origin passives and intercept the double-click. Keep the
  // real UI collapsed while exercising the visible text editor.
  const dockToggle=page.locator('#ownerDock [data-owner-collapse]');
  if(await dockToggle.getAttribute('aria-expanded')==='true')
   await dockToggle.click();
  // A source-backed profession count is not editable authorial copy, even
  // when old D1 overrides contain misleading RU/EN labels.
  await page.locator('#originTabs [data-origin-tab="class"]').click();
  const classCount=page.locator('#classCount');
  await classCount.waitFor({state:'visible'});
  assert.equal((await classCount.innerText()).trim(),'28 классов');
  assert.equal(await classCount.getAttribute('data-derived-game-count'),'classes');
  assert.equal(await classCount.getAttribute('data-i18n'),null);
  assert.equal(await classCount.getAttribute('aria-keyshortcuts'),null);
  assert.equal(await classCount.getAttribute('tabindex'),null);
  assert.equal(await classCount.evaluate(node=>
   node.classList.contains('origin-copy-editable')||
   node.classList.contains('ui-content-editable')),false);
  await classCount.dblclick();
  assert.equal(await classCount.locator('[data-owner-text-field]').count(),0);
  assert.equal(writes.length,0,'Derived profession counts cannot produce D1 CAS writes');
  await page.locator('#originTabs [data-origin-tab="race"]').click();
  // The passive remains selectable, but its caption edits directly without
  // a pencil. Escape must preserve the selected passive and avoid D1 writes.
  const passive=page.locator('#originPassives .origin-passive').first();
  await passive.waitFor({state:'visible'});
  assert.equal(await page.locator('#originPassives .owner-race-passive-edit').count(),0);
  const passiveLabel=passive.locator('b[data-edit-key^="skill.race."]');
  assert.equal(await passiveLabel.count(),1);
  const selectedPassive=await passive.getAttribute('aria-pressed');
  await passiveLabel.dblclick();
  const passiveEditor=passiveLabel.locator('[data-owner-text-field]');
  await passiveEditor.waitFor({state:'visible'});
  await passiveEditor.fill('Не сохраняем пассивку QA');
  await passiveEditor.press('Escape');
  assert.equal(await passive.getAttribute('aria-pressed'),selectedPassive,
   'Editing a racial skill name must not select a passive');
  assert.equal(writes.length,0,'Escape must not write a D1 skill name');
  // Edit the visible original status without altering the source skill or
  // selecting the passive. F2 remains the RU skill-name shortcut while
  // Shift+F2 opens the distinct authorial status copy.
  const badge=passive.locator('small').first();
  const originalSkillName=await passiveLabel.textContent();
  assert.equal((await badge.textContent()).trim(),'Выбрать');
  await badge.dblclick();
  const badgeEditor=badge.locator('[data-owner-text-field]');
  await badgeEditor.waitFor({state:'visible',timeout:12000});
  await badgeEditor.fill('Выбрать пассивку QA');
  await badgeEditor.press('Tab');
  await badgeEditor.waitFor({state:'detached',timeout:15000});
  await savedOverride('guideedit.book.origin.passive-select-caption',
   {ru:'Выбрать пассивку QA'});
  assert.equal((await badge.textContent()).trim(),'Выбрать пассивку QA');
  assert.equal(await passiveLabel.textContent(),originalSkillName);
  assert.equal(await passive.getAttribute('aria-pressed'),selectedPassive);
  await passive.focus();
  await passive.press('Shift+F2');
  const cancelBadge=badge.locator('[data-owner-text-field]');
  await cancelBadge.waitFor({state:'visible'});
  await cancelBadge.fill('Не сохраняем статус QA');
  await cancelBadge.press('Escape');
  assert.equal(await passive.getAttribute('aria-pressed'),selectedPassive);
  const passiveAriaPanel=page.locator('#ownerOriginPassiveAria');
  await passiveAriaPanel.locator('summary').click();
  const beforeAria=await passive.getAttribute('aria-label');
  assert.ok(beforeAria.startsWith(originalSkillName+' '));
  await passiveAriaPanel.locator('[data-owner-copy-id="passiveSelectAria"]').dblclick();
  const passiveAriaEdit=passiveAriaPanel.locator('[data-owner-text-field]');
  await passiveAriaEdit.waitFor({state:'visible'});
  await passiveAriaEdit.fill('— назначить QA');
  await passiveAriaEdit.press('Tab');
  await passiveAriaEdit.waitFor({state:'detached',timeout:15000});
  await savedOverride('guideedit.book.origin.passive-select-aria',
   {ru:'— назначить QA'});
  assert.equal(await passive.getAttribute('aria-label'),
   originalSkillName+' — назначить QA');
  assert.equal(await passive.getAttribute('aria-pressed'),selectedPassive);
  // The six-card preview and explicit confirmation expose owner-authored
  // accessibility copy, while source identities and the committed hero stay intact.
  const racePanel=page.locator('#ownerOriginRaceAria');
  await racePanel.locator('summary').click();
  assert.equal(await racePanel.locator('.studio-owner-interface-pencil').count(),0);
  const originalAlt=await page.locator('[data-race-preview="1"] img').getAttribute('alt');
  const originalChoose=await page.locator('#originRaceConfirm').getAttribute('aria-label');
  const raceBefore=JSON.parse(await page.evaluate(()=>
   localStorage.getItem('ps-build-studio.v1'))).race;
  const editRaceAria=async(key,value)=>{
   await racePanel.locator('[data-owner-copy-id="'+key+'"]').dblclick();
   const field=racePanel.locator('[data-owner-text-field]');
   await field.waitFor({state:'visible',timeout:10000});
   await field.fill(value);
   await field.press('Tab');
   await field.waitFor({state:'detached',timeout:15000});
  };
  await editRaceAria('racePortraitPreviewAria','Посмотреть облик QA');
  await savedOverride('guideedit.book.origin.race-portrait-preview-aria',
   {ru:'Посмотреть облик QA'});
  assert.equal(await page.locator('[data-race-preview]').count(),6);
  for(const label of await page.locator('[data-race-preview]').evaluateAll(nodes=>
   nodes.map(node=>node.getAttribute('aria-label'))))assert.match(label,/^Посмотреть облик QA /);
  await editRaceAria('racePortraitChooseAria','Выбрать облик QA');
  await savedOverride('guideedit.book.origin.race-portrait-choose-aria',
   {ru:'Выбрать облик QA'});
  assert.equal(await page.locator('[data-race-preview="1"] img').getAttribute('alt'),originalAlt,
   'Editing accessible copy must not edit the source race/gender');
  assert.equal(await page.locator('#originRaceConfirm').getAttribute('aria-label'),
   originalChoose.replace(/^Выбрать /,'Выбрать облик QA '));
  const countBeforeCancel=writes.length;
  await racePanel.locator('[data-owner-copy-id="raceGenderGroupAria"]').dblclick();
  const canceled=racePanel.locator('[data-owner-text-field]');
  await canceled.fill('Отмена QA');
  await canceled.press('Escape');
  assert.equal(writes.length,countBeforeCancel,'Escape cannot write new CAS');
  await page.locator('[data-race-preview="0"]').click();
  await page.waitForFunction(()=>document.querySelector('#raceGrid')?.dataset.previewRace==='0');
  assert.equal(await page.locator('#raceGrid').getAttribute('data-preview-race'),'0');
  assert.equal(await page.locator('.inline-owner-editor').count(),0,
   'Clicking the actual card image previews a race instead of opening the owner artwork editor');
  assert.match(await page.locator('[data-race-preview="0"]').getAttribute('aria-label'),
   /^Посмотреть облик QA /);
  assert.equal(await page.locator('.origin-race-sex-controls').getAttribute('aria-label'),
   'Образ героя','Canceled owner draft must leave the visible source caption intact');
  assert.match(await page.locator('#originRaceConfirm').getAttribute('aria-label'),
   /^Выбрать облик QA /);
  assert.notEqual(await page.locator('#originRaceConfirm').getAttribute('aria-label'),
   originalChoose.replace(/^Выбрать /,'Выбрать облик QA '));
  assert.equal(JSON.parse(await page.evaluate(()=>
   localStorage.getItem('ps-build-studio.v1'))).race,raceBefore,
   'Preview navigation cannot change the selected race');
  const writesBeforeArtwork=writes.length;
  const previewCard=page.locator('[data-race-preview="0"]');
  await previewCard.focus();await previewCard.press('F2');
  const artworkEditor=page.getByRole('dialog',{name:'Изменение visual.race.0.f',exact:true});
  await artworkEditor.waitFor({state:'visible'});
  assert.match(await artworkEditor.locator('[aria-label="Путь к изображению"]').textContent(),/human_f\.webp/);
  await artworkEditor.getByRole('button',{name:'Закрыть редактор',exact:true}).click();
  const imageAction=page.locator('.origin-race-artwork-edit');
  assert.match(await imageAction.getAttribute('aria-label'),/^Изменить изображение/);
  await imageAction.click();
  await artworkEditor.waitFor({state:'visible'});
  await artworkEditor.getByRole('button',{name:'Закрыть редактор',exact:true}).click();
  assert.equal(writes.length,writesBeforeArtwork,'Opening and closing the original artwork editor is read-only');
  assert.equal(JSON.parse(await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1'))).race,raceBefore);

  // The new compact summary has the same owner CAS contract. A gameplay
  // repaint must retain its live editor and reconcile the skipped summary
  // when that editor finishes, including a save which is still in flight.
  const suffix=page.locator('#originSummary [data-origin-copy-key="summaryLevelSuffix"]');
  const setLevel=value=>page.locator('#level').evaluate((node,value)=>{
   node.value=String(value);node.dispatchEvent(new Event('input',{bubbles:true}));
  },value);
  const initialLevel=Number(await page.locator('#originLevelNumber').inputValue());
  await suffix.focus();await suffix.press('F2');
  const summaryEditor=suffix.locator('[data-owner-text-field]');
  await summaryEditor.fill('Черновик уровня QA');
  await summaryEditor.evaluate(node=>{window.__originActiveSummaryDraft=node});
  const writesBeforeSummary=writes.length;
  await setLevel(initialLevel+1);
  assert.equal(await summaryEditor.evaluate(node=>node===window.__originActiveSummaryDraft),true);
  assert.equal(await summaryEditor.textContent(),'Черновик уровня QA');
  assert.equal(await summaryEditor.evaluate(node=>document.activeElement===node),true,
   'An unrelated render must preserve the active contenteditable and keyboard focus');
  await summaryEditor.press('Escape');
  await page.waitForFunction(value=>document.querySelector('#originSummary')?.dataset.level===String(value),initialLevel+1);
  assert.equal(await suffix.textContent(),'ур.');
  assert.equal(writes.length,writesBeforeSummary,'Escape must not save the preserved draft');
  assert.equal(await suffix.evaluate(node=>document.activeElement===node),true,
   'After a deferred summary repaint Escape restores the current visible caption focus');
  await setLevel(initialLevel);
  await suffix.focus();await suffix.press('F2');
  await summaryEditor.fill('ур. QA');
  await summaryEditor.evaluate(node=>{window.__originPendingSummaryDraft=node});
  delayOriginSave=true;
  await summaryEditor.press('Tab');
  for(let i=0;i<100&&!resumeOriginSave;i++)await page.waitForTimeout(20);
  assert.equal(typeof resumeOriginSave,'function','The explicit owner save must reach mocked D1 CAS');
  await setLevel(initialLevel+1);
  assert.equal(await summaryEditor.evaluate(node=>node===window.__originPendingSummaryDraft),true,
   'A pending CAS must keep its exact submitted editor mounted during a level change');
  assert.equal(await summaryEditor.textContent(),'ур. QA');
  resumeOriginSave();resumeOriginSave=null;
  await savedOverride('guideedit.book.origin.summary-level-suffix',{ru:'ур. QA'});
  await page.waitForFunction(value=>document.querySelector('#originSummary')?.dataset.level===String(value),initialLevel+1);
  assert.equal(await suffix.textContent(),'ур. QA');
  assert.equal(await summaryEditor.count(),0);
  await setLevel(initialLevel);
  await dockToggle.click();
  await page.locator('#ownerDock [data-owner-undo]').click();
  await page.waitForFunction(()=>document.querySelector(
   '#originSummary [data-origin-copy-key="summaryLevelSuffix"]')?.textContent==='ур.');
  assert.equal(Object.hasOwn(values,'guideedit.book.origin.summary-level-suffix'),false,
   'Undo removes only the newly added summary override');
  assert.equal(resets.at(-1)?.key,'guideedit.book.origin.summary-level-suffix');
  await dockToggle.click();
  const draftBeforeCaptions=await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1'));
  const editOriginCaption=async(key,value)=>{
   const caption=page.locator('[data-origin-copy-key="'+key+'"]').first();
   await caption.focus();await caption.press('F2');
   const field=page.locator('[data-owner-inline-draft]').first();
   await field.waitFor({state:'visible'});await field.fill(value);await field.press('Tab');
   await field.waitFor({state:'detached',timeout:15000});
   await savedOverride('guideedit.book.origin.'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),{ru:value});
   assert.equal(await caption.textContent(),value);
  };
  for(const [key,value] of [['racePreviewPrefix','Просмотр QA:'],
   ['raceFemaleLabel','Жен. QA'],['raceMaleLabel','Муж. QA']])
   await editOriginCaption(key,value);
  assert.equal(await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1')),draftBeforeCaptions,
   'Editing preview/gender labels must not commit a race or alter the saved hero');

  // Origin Stats owner captions are source-only; live point totals remain game data.
  await page.locator('#originTabs [data-origin-tab="stats"]').click();
  const statSummary=page.locator('#originStatSummary');
  await statSummary.waitFor({state:'visible'});
  const originalStatSummary=await statSummary.textContent();
  const statInput=page.locator('#originStats .origin-stat-input').first();
  const originalStatInput=await statInput.inputValue();
  for(const [key,value] of [['attributeCaption','Параметр QA'],['baseCaption','База QA'],
   ['nextCostPrefix','Следующий +1 QA'],['pointsSuffix','очков QA'],
   ['allocationFootnote','Пояснение базы и итога QA']]){
   const caption=page.locator('#originStats [data-owner-copy-id="'+key+'"]').first();
   await caption.focus();await caption.press('F2');
   const field=caption.locator('[data-owner-text-field]');
   await field.waitFor({state:'visible'});await field.fill(value);await field.press('Tab');
   await field.waitFor({state:'detached',timeout:15000});
   await savedOverride('guideedit.book.stats-ui.'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),{ru:value});
   for(const text of await page.locator('#originStats [data-owner-copy-id="'+key+'"]')
    .allTextContents())assert.equal(text,value,'All mounted copies of '+key+' update in place');
  }
  assert.equal(await statInput.inputValue(),originalStatInput);
  assert.equal(await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1')),draftBeforeCaptions,
   'New stat captions cannot change any game allocation or saved item');
  const hpSource=await page.locator('#originHp').textContent();
  const mpSource=await page.locator('#originMp').textContent();
  assert.equal(await page.locator('#originVitals').getAttribute('aria-label'),
   'ОЗ '+hpSource+', ОМ '+mpSource);
  const statLabel=statSummary.locator('[data-owner-copy-id="remainingPrefix"]');
  assert.equal(await statLabel.textContent(),'Свободно:');
  await statLabel.dblclick();
  const copyEdit=statLabel.locator('[data-owner-text-field]');
  await copyEdit.waitFor({state:'visible'});
  await copyEdit.fill('Свободные очки QA:');
  await copyEdit.press('Tab');
  await copyEdit.waitFor({state:'detached',timeout:15000});
  await savedOverride('guideedit.book.stats-ui.remaining-prefix',
   {ru:'Свободные очки QA:'});
  assert.equal(await statLabel.textContent(),'Свободные очки QA:');
  assert.equal(await statInput.inputValue(),originalStatInput);
  assert.equal((await statSummary.textContent()).replace('Свободные очки QA:',
   'Свободно:'),originalStatSummary);
  const statAriaPanel=page.locator('#ownerOriginStatsCopy');
  await statAriaPanel.locator('summary').click();
  const statIncrease=statAriaPanel.locator('[data-owner-copy-id="increaseAria"]');
  await statIncrease.dblclick();
  const plusCopyEdit=statIncrease.locator('[data-owner-text-field]');
  await plusCopyEdit.waitFor({state:'visible'});
  await plusCopyEdit.fill('Увеличить характеристику QA');
  await plusCopyEdit.press('Tab');
  await plusCopyEdit.waitFor({state:'detached',timeout:15000});
  await savedOverride('guideedit.book.stats-ui.increase-aria',
   {ru:'Увеличить характеристику QA'});
  const statPlus=page.locator('#originStats .stat-step-increment').first();
  assert.match(await statPlus.getAttribute('aria-label'),
   /^Увеличить характеристику QA Выносливость/);
  assert.equal(await statInput.inputValue(),originalStatInput);
  await page.locator('#originTabs [data-origin-tab="race"]').click();
  // Source-backed caps are not authorial copy. Edit the visible caption
  // directly while keeping the cap number and the growth state untouched.
  await openEditableTrack();
  const capLabel=page.locator('#pathGrowthPage .path-limit-copy').first();
  await capLabel.waitFor({state:'visible',timeout:15000});
  const capNumber=page.locator('#pathGrowthPage .path-limit-number').first();
  const originalCap=await capNumber.textContent();
  assert.ok(/^\s*[0-9]+$/.test(originalCap),'The fixture needs a real numeric branch cap');
  await capLabel.dblclick();
  const capInput=capLabel.locator('[data-owner-text-field]');
  await capInput.waitFor({state:'visible'});
  await capInput.fill('Лимит ветки:');
  await capInput.press('Tab');
  await page.waitForFunction(()=>document.querySelector('#pathGrowthPage .path-limit-copy')
   ?.textContent==='Лимит ветки:',null,{timeout:12000});
  await savedOverride('guideedit.book.path.path-limit-points',
   {ru:'Лимит ветки:'});
  assert.equal(await page.locator('#pathGrowthPage .path-limit-number').first().textContent(),
   originalCap,'Editing the author label must not overwrite branch point caps');
  await openSpecial();
  // Author edits a hint through the ONE compact owner panel. The disabled
  // Racial branch and current hero remain mounted; no per-card pencil.
  const pathHelp=page.locator('#ownerPathHelpCopy');
  await pathHelp.locator('summary').click();
  const racialHelp=pathHelp.locator('.studio-owner-interface-row').filter({hasText:'Расовая ветка'});
  assert.equal(await racialHelp.locator('.studio-owner-interface-pencil').count(),0);
  await racialHelp.locator('.studio-owner-interface-value').dblclick();
  const helpEdit=racialHelp.locator('[data-owner-text-field]');
  await helpEdit.waitFor({state:'visible'});
  await helpEdit.fill('Расовую ветку нельзя прокачать QA');
  await helpEdit.press('Tab');
  await savedOverride('guideedit.book.path.racial-unavailable-aria',
   {ru:'Расовую ветку нельзя прокачать QA'});
  await page.waitForFunction(()=>document.querySelector('.right button.path-racial-unavailable')
   ?.getAttribute('aria-label')==='Расовую ветку нельзя прокачать QA',
   null,{timeout:12000});
  const racial=page.locator('.right .path-racial-owner-row');
  assert.equal(await racial.locator('button.path-racial-unavailable').isDisabled(),true);
  assert.equal(await racial.locator('button.path-racial-pencil').count(),0,
   'Racial caption does not need a rename pencil');
  assert.equal(await racial.locator('button.path-racial-unavailable button').count(),0);
  await racial.locator('strong').dblclick();
  const edit=racial.locator('strong [data-owner-text-field]');
  await edit.waitFor({state:'visible'});
  await edit.fill('Расовые умения QA');
  await edit.press('Tab');
  console.log('Racial 648: RU submitted');
  await page.waitForFunction(()=>document.querySelector(
   '.right .path-racial-owner-row strong')?.textContent==='Расовые умения QA',
   null,{timeout:12000});
  await savedOverride('guideedit.book.path.racial-branch',
   {ru:'Расовые умения QA'});
  const group=page.locator('.right .game-tree-head-row').filter({
   has:page.locator('[data-path-group="special"]')});
  assert.equal(await group.locator('button.path-group-pencil').count(),0);
  await group.locator('.game-tree-head strong').dblclick();
  const groupEdit=group.locator('.game-tree-head strong [data-owner-text-field]');
  await groupEdit.waitFor({state:'visible'});
  await groupEdit.fill('Особое QA');
  await groupEdit.press('Tab');
  console.log('Racial 648: group title submitted');
  await page.waitForFunction(()=>document.querySelector(
   '.right [data-path-group="special"] strong')?.textContent==='Особое QA',
   null,{timeout:12000});
  assert.equal(await group.locator('button.path-group-pencil').count(),0);
  await page.locator('#locale [data-locale="en"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  assert.equal(await page.locator('#originSummary [data-origin-copy-key="summaryLevelSuffix"]').textContent(),'lvl');
  for(const [key,value] of [['racePreviewPrefix','Preview:'],['raceFemaleLabel','Female'],['raceMaleLabel','Male']])
   assert.equal(await page.locator('[data-origin-copy-key="'+key+'"]').first().textContent(),value,
    key+': RU copy must not replace the English source fallback');
  for(const [key,value] of [['attributeCaption','Attribute'],['baseCaption','Base'],
   ['nextCostPrefix','+1 costs'],['pointsSuffix','pts'],
   ['allocationFootnote','Base excludes bonuses. Total includes applicable bonuses.']])
   assert.equal(await page.locator('#originStats [data-owner-copy-id="'+key+'"]').first().textContent(),value);
  assert.equal(await page.locator('#originStatSummary [data-owner-copy-id="remainingPrefix"]')
   .textContent(),'Available:');
  assert.match(await page.locator('#originStats .stat-step-increment').first()
   .getAttribute('aria-label'),/^Increase Vitality/);
  const enPassive=page.locator('#originPassives .origin-passive').first();
  assert.equal((await enPassive.locator('small').textContent()).trim(),'Select');
  assert.match(await enPassive.getAttribute('aria-label'),/ — select$/,
   'A Russian D1 override must not replace English accessible source copy');
  assert.equal(await enPassive.getAttribute('aria-pressed'),selectedPassive);
  assert.match(await page.locator('[data-race-preview]').first()
   .getAttribute('aria-label'),/^Preview /,
   'RU CAS must not change the EN default');
  // This smoke visited Origin Stats earlier. Return through the actual
  // tab before editing Race-only accessibility, never force-click hidden UI.
  await page.locator('#originTabs [data-origin-tab="race"]').click();
  await page.locator('#originPanelRace').waitFor({state:'visible'});
  const racePanelEn=page.locator('#ownerOriginRaceAria');
  if(!await racePanelEn.evaluate(node=>node.open))
   await racePanelEn.locator('summary').click();
  await racePanelEn.locator('[data-owner-copy-id="racePortraitChooseAria"]').dblclick();
  const raceEnEdit=racePanelEn.locator('[data-owner-text-field]');
  await raceEnEdit.fill('Select portrait QA');
  await raceEnEdit.press('Tab');
  await raceEnEdit.waitFor({state:'detached',timeout:15000});
  await savedOverride('guideedit.book.origin.race-portrait-choose-aria',
   {ru:'Выбрать облик QA',en:'Select portrait QA'});
  // The mock sees D1 CAS before the client finishes patching the mounted
  // ARIA name. Assert actual DOM reconciliation, not only the remote mock.
  await page.waitForFunction(()=>
   document.querySelector('#originRaceConfirm')?.getAttribute('aria-label')
    ?.startsWith('Select portrait QA '),null,{timeout:15000});
  assert.match(await page.locator('#originRaceConfirm').getAttribute('aria-label'),
   /^Select portrait QA /);
  assert.equal((await page.locator('#classCount').textContent()).trim(),'28 classes');
  assert.equal(await page.locator('#classCount [data-owner-text-field]').count(),0);
  await openSpecial();
  const pathEnHelp=page.locator('#ownerPathHelpCopy');
  // Locale changes preserve the expanded owner panel; clicking Summary
  // unconditionally would collapse an already-open panel.
  if(!await pathEnHelp.evaluate(el=>el.open))
   await pathEnHelp.locator('summary').click();
  assert.equal(await pathEnHelp.evaluate(el=>el.open),true);
  const enRacialHelp=pathEnHelp.locator('.studio-owner-interface-row').filter({hasText:'Racial branch'});
  assert.equal(await enRacialHelp.locator('.studio-owner-interface-pencil').count(),0);
  await enRacialHelp.locator('.studio-owner-interface-value').dblclick();
  const enHelpEdit=enRacialHelp.locator('[data-owner-text-field]');
  await enHelpEdit.waitFor({state:'visible'});
  await enHelpEdit.fill('Racial mastery cannot be allocated QA');
  await enHelpEdit.press('Tab');
  await savedOverride('guideedit.book.path.racial-unavailable-aria',
   {ru:'Расовую ветку нельзя прокачать QA',en:'Racial mastery cannot be allocated QA'});
  await page.waitForFunction(()=>document.querySelector('.right button.path-racial-unavailable')
   ?.getAttribute('aria-label')==='Racial mastery cannot be allocated QA',
   null,{timeout:12000});
  const en=page.locator('.right .path-racial-owner-row');
  assert.equal((await en.locator('strong').innerText()).trim(),'Racial');
  await en.locator('strong').dblclick();
  const enEditor=en.locator('strong [data-owner-text-field]');
  await enEditor.fill('Race traits QA');await enEditor.press('Tab');
  console.log('Racial 648: EN submitted');
  await page.waitForFunction(()=>document.querySelector(
   '.right .path-racial-owner-row strong')?.textContent==='Race traits QA',
   null,{timeout:12000});
  await savedOverride('guideedit.book.path.racial-branch',
   {ru:'Расовые умения QA',en:'Race traits QA'});
  assert.equal(await en.locator('button.path-racial-unavailable').isDisabled(),true);
  // Locale switching must preserve the Russian copy while exposing an
  // independently editable English caption, not the numeric branch cap.
  await openEditableTrack();
  const capEn=page.locator('#pathGrowthPage .path-limit-copy').first();
  await capEn.waitFor({state:'visible',timeout:15000});
  assert.equal(await capEn.textContent(),'Limit (pts):');
  const enCapNumber=await page.locator('#pathGrowthPage .path-limit-number').first()
   .textContent();
  await capEn.dblclick();
  const capEnInput=capEn.locator('[data-owner-text-field]');
  await capEnInput.waitFor({state:'visible'});
  await capEnInput.fill('Branch ceiling:');
  await capEnInput.press('Tab');
  await page.waitForFunction(()=>document.querySelector('#pathGrowthPage .path-limit-copy')
   ?.textContent==='Branch ceiling:',null,{timeout:12000});
  await savedOverride('guideedit.book.path.path-limit-points',
   {ru:'Лимит ветки:',en:'Branch ceiling:'});
  assert.equal(await page.locator('#pathGrowthPage .path-limit-number').first()
   .textContent(),enCapNumber);
  const metricsPanel=page.locator('#ownerPathMetricsCopy');
  if(!await metricsPanel.evaluate(el=>el.open))await metricsPanel.locator('summary').click();
  const classLimitRow=metricsPanel.locator('.studio-owner-interface-row').filter({hasText:'Class limit on track'});
  const railLimit=page.locator('#pathGrowthPage .inline-mastery-locked').first();
  const originalLimit=await railLimit.getAttribute('aria-label');
  assert.match(originalLimit,/^Class limit: \d+ \/ 90$/);
  // The real branch count exposes one D1-editable RU/EN caption and
  // three immutable source values (innate/invested/mastery).
  const branchStats=page.locator(
   '#pathGrowthPage .branch-row[data-path-branch][aria-expanded="true"] .count').first();
  await branchStats.waitFor({state:'visible',timeout:12000});
  const originalStats=await branchStats.getAttribute('aria-label');
  assert.match(originalStats,/^Innate \/ invested \/ mastery: \d+ \/ \d+ \/ \d+$/);
  const sourceCount=await branchStats.textContent();
  const statsRow=metricsPanel.locator('.studio-owner-interface-row')
   .filter({hasText:'Accessible branch stats'});
  await statsRow.locator('.studio-owner-interface-value').dblclick();
  const statsEditor=statsRow.locator('[data-owner-text-field]');
  await statsEditor.waitFor({state:'visible'});
  await statsEditor.fill('Branch stats QA:');await statsEditor.press('Tab');
  await savedOverride('guideedit.book.path.path-branch-stats-aria',
   {en:'Branch stats QA:'});
  await page.waitForFunction(()=>document.querySelector(
   '#pathGrowthPage .branch-row[data-path-branch][aria-expanded="true"] .count')
    ?.getAttribute('aria-label')?.startsWith('Branch stats QA:'),
   null,{timeout:12000});
  assert.equal(await branchStats.getAttribute('aria-label'),
   originalStats.replace('Innate / invested / mastery:','Branch stats QA:'));
  assert.equal(await branchStats.textContent(),sourceCount,
   'D1 caption changes must not alter the numeric branch summary');
  await classLimitRow.locator('.studio-owner-interface-value').dblclick();
  const classLimitEditor=classLimitRow.locator('[data-owner-text-field]');
  await classLimitEditor.waitFor({state:'visible'});
  await classLimitEditor.fill('Class rail limit QA:');await classLimitEditor.press('Tab');
  await savedOverride('guideedit.book.path.path-class-limit-aria',{en:'Class rail limit QA:'});
  await page.waitForFunction(()=>document.querySelector('#pathGrowthPage .inline-mastery-locked')
   ?.getAttribute('aria-label')?.startsWith('Class rail limit QA:'),null,{timeout:12000});
  assert.equal(await railLimit.getAttribute('aria-label'),originalLimit.replace('Class limit:','Class rail limit QA:'));
  assert.equal(await page.locator('#pathGrowthPage .path-limit-number').first().textContent(),enCapNumber);
  // Shared group metric captions can now be edited where the owner sees
  // them, while all three numbers and the group disclosure remain intact.
  const groupCount=page.locator('#pathGrowthPage .path-group-summary').first();
  await groupCount.waitFor({state:'visible',timeout:12000});
  const groupValuesBefore=await groupCount.locator('.path-group-summary-value').allTextContents();
  const groupButton=groupCount.locator('xpath=..');
  const expandedBefore=await groupButton.getAttribute('aria-expanded');
  const groupMetric=groupCount.locator('.path-group-summary-copy').first();
  assert.equal(await groupMetric.innerText(),'trained');
  // F2 after the first owner pointer click must cancel the pending action
  // across every caption in this same native group button.
  await groupMetric.click();
  await groupMetric.press('F2');
  const groupMetricEditor=groupMetric.locator('[data-owner-text-field]');
  await groupMetricEditor.waitFor({state:'visible'});
  await page.waitForTimeout(600);
  assert.equal(await groupButton.getAttribute('aria-expanded'),expandedBefore);
  await groupMetricEditor.press('Escape');
  await groupMetricEditor.waitFor({state:'detached'});
  await groupMetric.dblclick();
  await groupMetricEditor.waitFor({state:'visible'});
  await groupMetricEditor.fill('mastered QA');
  await groupMetricEditor.press('Tab');
  await savedOverride('guideedit.book.path.path-group-trained',{en:'mastered QA'});
  assert.equal(await groupMetric.innerText(),'mastered QA');
  assert.deepEqual(await groupCount.locator('.path-group-summary-value').allTextContents(),
   groupValuesBefore,'Editing a shared metric cannot overwrite game totals');
  assert.equal(await groupButton.getAttribute('aria-expanded'),expandedBefore);

  // The expandable rail keeps its live skill count outside the owner D1
  // editor. Double-clicking the author caption must not toggle the summary.
  const unlock=page.locator('#pathGrowthPage .path-unlock-details summary').first();
  await unlock.waitFor({state:'visible',timeout:15000});
  const countBefore=await unlock.locator('.path-unlock-count').textContent();
  const openBefore=await unlock.evaluate(el=>el.parentElement.open);
  const railCaption=unlock.locator('.path-unlock-heading');
  assert.equal(await railCaption.innerText(),'Skills on track');
  await railCaption.click();
  await railCaption.press('F2');
  const railEditor=railCaption.locator('[data-owner-text-field]');
  await railEditor.waitFor({state:'visible'});
  await page.waitForTimeout(600);
  assert.equal(await unlock.evaluate(el=>el.parentElement.open),openBefore);
  await railEditor.press('Escape');
  await railEditor.waitFor({state:'detached'});
  await railCaption.dblclick();
  await railEditor.waitFor({state:'visible'});
  await railEditor.fill('Skills on this rail QA');
  await railEditor.press('Tab');
  await savedOverride('guideedit.book.path.skills-on-track-caption',
   {en:'Skills on this rail QA'});
  assert.equal(await railCaption.innerText(),'Skills on this rail QA');
  assert.equal(await unlock.locator('.path-unlock-count').textContent(),countBefore,
   'The source-derived skill count and punctuation must remain byte-identical');
  assert.equal(await unlock.evaluate(el=>el.parentElement.open),openBefore,
   'Renaming a summary caption must not toggle the skills disclosure');
  assert.equal(await unlock.locator('button.path-owner-pencil').count(),0);

  // Every skill milestone keeps its threshold and source skill name outside
  // the RU/EN author caption, even when edited on a real clickable row.
  const unlockDetails=unlock.locator('xpath=..');
  if(!await unlockDetails.evaluate(el=>el.open))
   await unlock.locator('.path-unlock-count').click();
  const milestone=unlockDetails.locator('button.path-unlock-skill').first();
  await milestone.waitFor({state:'visible',timeout:12000});
  const sourceSkillBefore=await milestone.locator('.path-unlock-copy strong').innerText();
  const thresholdBefore=await milestone.locator('.path-unlock-status span').first().innerText();
  const unit=milestone.locator('.path-unlock-unit');
  assert.equal(await unit.innerText(),'pts');
  await unit.dblclick();
  const unitEditor=unit.locator('[data-owner-text-field]');
  await unitEditor.waitFor({state:'visible'});
  await unitEditor.fill('milestone pts QA');
  await unitEditor.press('Tab');
  await savedOverride('guideedit.book.path.path-unlock-points',
   {en:'milestone pts QA'});
  assert.equal(await unit.innerText(),'milestone pts QA');
  assert.equal(await milestone.locator('.path-unlock-status span').first().innerText(),
   thresholdBefore);
  assert.equal(await milestone.locator('.path-unlock-copy strong').innerText(),
   sourceSkillBefore,'An owner caption never renames the catalog skill');
  await page.waitForFunction(()=>[...document.querySelectorAll(
   '#pathGrowthPage button.path-unlock-skill')].some(node=>
    node.getAttribute('aria-label')?.includes('milestone pts QA')),
   null,{timeout:12000});
  assert.match(await milestone.getAttribute('aria-label'),/milestone pts QA/,
   'The same D1 key refreshes the accessible action label after inline save');
  assert.equal(await page.locator('#pathGrowthPage').isVisible(),true,
   'Double-clicking a milestone caption must not navigate to skill details');

  // New D1 caption: never edit or persist the computed number of skills.
  await page.locator('#pathSkillsTab').click();
  const more=page.locator('#pathSkillGallery button.path-show-more');
  await more.waitFor({state:'visible',timeout:15000});
  const before=Number((await more.locator('.path-more-count').innerText()).match(/[0-9]+/)?.[0]);
  assert.ok(before>0,'Fixture must have more than the initial 24 future-learnable skills');
  assert.equal(await page.locator('#pathSkillGallery .path-more-pencil').count(),0);
  const moreCaption=more.locator('.path-more-copy');
  await moreCaption.click();
  // The caption lives inside a native button: send F2 to the focused button.
  // Owner renderer forwards it to that exact caption without a second tab stop.
  await more.press('F2');
  const moreEditor=more.locator('.path-more-copy [data-owner-text-field]');
  await moreEditor.waitFor({state:'visible'});
  await page.waitForTimeout(600);
  assert.equal(Number((await more.locator('.path-more-count').innerText()).match(/[0-9]+/)?.[0]),before);
  await moreEditor.press('Escape');
  await moreEditor.waitFor({state:'detached'});
  await moreCaption.dblclick();
  await moreEditor.waitFor({state:'visible'});
  await moreEditor.fill('More skills QA');await moreEditor.press('Tab');
  await page.waitForFunction(()=>document.querySelector(
   '#pathSkillGallery .path-more-copy')?.textContent==='More skills QA',
   null,{timeout:12000});
  await savedOverride('guideedit.book.path.skill-show-more',
   {en:'More skills QA'});
  assert.equal(await page.locator('#pathSkillGallery .path-more-pencil').count(),0);
  assert.equal(Number((await more.locator('.path-more-count').innerText()).match(/[0-9]+/)?.[0]),before);
  // The number is not the owner-editable caption: one click loads skills.
  await more.locator('.path-more-count').click();
  const remaining=page.locator('#pathSkillGallery .path-more-count');
  const after=await remaining.count()?
   Number((await remaining.innerText()).match(/[0-9]+/)?.[0]):0;
  assert.equal(after,Math.max(0,before-24),
   'Show more count reflects only skills this class can eventually learn');
  console.log('Chromium 0.649 Show more EN D1 caption and dynamic skill count passed');
  // Pick a JUGGERNAUT-compatible skill with a real predecessor requirement.
  // Search by source ID is test-only; game IDs are not displayed to players.
  // The real search starts read-only to block password-manager injection.
  // A user's focus/click unlocks it; programmatic fill must follow that gesture.
  const search=page.locator('#pathSkillSearch');
  await search.click();
  assert.equal(await search.isEditable(),true);
  await search.fill('110101002');
  const skillCard=page.locator('#pathSkillGallery [data-skill-id="110101002"]');
  await skillCard.waitFor({state:'visible',timeout:12000});
  await skillCard.click();
  const prereq=page.locator('#pathSkillDetails .path-skill-previous-row');
  await prereq.waitFor({state:'visible',timeout:12000});
  const requiredName=await prereq.locator('.path-skill-previous-value').innerText();
  assert.ok(requiredName.trim(),'The source prerequisite name must remain visible');
  assert.equal((await prereq.locator('.path-skill-previous-label').innerText()).trim(),
   'Previous skill');
  assert.equal(await prereq.locator('.path-owner-pencil').count(),0);
  await prereq.locator('.path-skill-previous-label').dblclick();
  const prereqEdit=prereq.locator('[data-owner-text-field]');
  await prereqEdit.waitFor({state:'visible'});
  await prereqEdit.fill('Prerequisite QA');await prereqEdit.press('Tab');
  await page.waitForFunction(()=>document.querySelector(
   '#pathSkillDetails .path-skill-previous-label')
   ?.textContent==='Prerequisite QA',null,{timeout:12000});
  await savedOverride('guideedit.book.path.skill-previous-label',
   {en:'Prerequisite QA'});
  assert.equal(await prereq.locator('.path-skill-previous-value').innerText(),requiredName,
   'D1 text changes must not rename the required source skill');
  console.log('Chromium 0.650 bilingual prerequisite caption and game-data separation passed');
  // Review the exact source-authored pager connector, not selected-skill
  // index or count. Clearing search leaves the current skill pinned.
  await search.fill('');
  const pathPager=page.locator('#pathSkillDetails .path-skill-list-nav');
  await pathPager.waitFor({state:'visible',timeout:12000});
  const pagerCurrent=pathPager.locator('.path-skill-list-current');
  const pagerTotal=pathPager.locator('.path-skill-list-total');
  const currentBefore=await pagerCurrent.innerText();
  const totalBefore=await pagerTotal.innerText();
  assert.ok(Number(totalBefore.trim())>1);
  const pagerWord=pathPager.locator('.path-skill-pager-separator');
  assert.equal(await pagerWord.innerText(),'/');
  assert.equal(await pathPager.locator('.path-owner-pencil').count(),0);
  await pagerWord.dblclick();
  const pagerEditor=pagerWord.locator('[data-owner-text-field]');
  await pagerEditor.waitFor({state:'visible',timeout:12000});
  await pagerEditor.fill('of QA');
  await pagerEditor.press('Tab');
  await pagerEditor.waitFor({state:'detached',timeout:15000});
  await savedOverride('guideedit.book.path.skill-pager-separator',{en:'of QA'});
  assert.equal(await pagerWord.innerText(),'of QA');
  assert.equal(await pagerCurrent.innerText(),currentBefore);
  assert.equal(await pagerTotal.innerText(),totalBefore);
  // A successfully saved caption must not cause the selected skill to
  // navigate, reorder, or lose its independent prerequisite value.
  assert.equal(await prereq.locator('.path-skill-previous-value').innerText(),requiredName);
  console.log('Chromium #390 Path pager RU/EN D1 author words separated from live counts');

  // The mounted Path budget may not discard its inline editor on a rerender.
  const budget=page.locator('#budgetState');
  const budgetCopy=budget.locator('[data-path-budget-copy="budgetAvailable"]');
  await budgetCopy.waitFor({state:'visible',timeout:15000});
  assert.equal(await budgetCopy.innerText(),'Available');
  assert.equal(await budget.locator('.studio-owner-interface-pencil').count(),0);
  const budgetNumbers=await budget.locator('[data-path-budget-row] strong').allTextContents();
  const professionBefore=await budget.locator('#activeJob').innerText();
  await budgetCopy.dblclick();
  const budgetEditor=budgetCopy.locator('[data-owner-text-field]');
  await budgetEditor.waitFor({state:'visible'});
  await budgetEditor.fill('Free allocation QA');
  await page.locator('#level').evaluate(node=>
   node.dispatchEvent(new Event('input',{bubbles:true})));
  assert.equal(await budgetEditor.count(),1,'Stat re-render lost open budget edit');
  assert.deepEqual(await budget.locator('[data-path-budget-row] strong').allTextContents(),
   budgetNumbers);
  await budgetEditor.press('Tab');
  await budgetEditor.waitFor({state:'detached',timeout:15000});
  await savedOverride('guideedit.book.path.budget-available',{en:'Free allocation QA'});
  assert.equal(await budgetCopy.innerText(),'Free allocation QA');
  assert.equal(await budget.locator('#activeJob').innerText(),professionBefore);
  await page.locator('#locale [data-locale="ru"]').click();
  assert.equal(await budgetCopy.innerText(),'Свободно');
  await budgetCopy.dblclick();
  const cancelBudget=budgetCopy.locator('[data-owner-text-field]');
  await cancelBudget.waitFor({state:'visible'});
  await cancelBudget.fill('Не сохранять');
  await cancelBudget.press('Escape');
  assert.equal(await budgetCopy.innerText(),'Свободно');
  assert.deepEqual(JSON.parse(values['guideedit.book.path.budget-available']),
   {en:'Free allocation QA'});
  await budgetCopy.dblclick();
  const saveBudget=budgetCopy.locator('[data-owner-text-field]');
  await saveBudget.waitFor({state:'visible'});
  await saveBudget.fill('Свободные очки QA');
  await saveBudget.press('Tab');
  await saveBudget.waitFor({state:'detached',timeout:15000});
  await savedOverride('guideedit.book.path.budget-available',
   {en:'Free allocation QA',ru:'Свободные очки QA'});
  await page.locator('#locale [data-locale="en"]').click();
  assert.equal(await budgetCopy.innerText(),'Free allocation QA');
  assert.deepEqual(await budget.locator('[data-path-budget-row] strong').allTextContents(),
   budgetNumbers);
  assert.equal(await budget.locator('#activeJob').innerText(),professionBefore);
  console.log('Chromium #390 Path budget RU/EN CAS, Escape, numeric integrity passed');

  // Book navigation keeps original source-backed D1 keys; ARIA numbers and
  // current chapter are composed from runtime state, never an owner string.
  await page.locator('#hero').click();
  const heroBook=page.locator('#stageAttributes');
  await heroBook.waitFor({state:'visible',timeout:12000});
  const originalCount=await heroBook.locator('.stage-book-title-count').innerText();
  assert.match(await heroBook.getAttribute('aria-label'),
   /^Hero Book\. .*\. Chapter 1 of 6$/);
  const ariaPanel=heroBook.locator('#ownerBookAccessibilityCopy');
  await ariaPanel.locator('summary').click();
  assert.equal(await ariaPanel.locator('.stage-guide-edit-hint').count(),0);
  const ariaLead=ariaPanel.locator('[data-book-a11y-owner="regionLead"]');
  await ariaLead.dblclick();
  const introInput=ariaLead.locator('[data-owner-text-field]');
  await introInput.waitFor({state:'visible'});
  await introInput.fill('Hero dossier QA.');
  await introInput.press('Tab');
  await introInput.waitFor({state:'detached',timeout:15000});
  await savedOverride('guideedit.book.book-aria.region-lead',
   {en:'Hero dossier QA.'});
  assert.match(await heroBook.getAttribute('aria-label'),/^Hero dossier QA\./);
  assert.equal(await heroBook.locator('.stage-book-title-count').innerText(),originalCount);
  // The collapsed non-pointer panel must support F2 and Escape on a
  // genuinely focusable caption, without producing another D1 CAS write.
  await ariaLead.focus();
  assert.equal(await ariaLead.getAttribute('tabindex'),'0');
  await ariaLead.press('F2');
  const cancelledBook=ariaLead.locator('[data-owner-text-field]');
  await cancelledBook.waitFor({state:'visible'});
  await cancelledBook.fill('Discard accessibility draft');
  await cancelledBook.press('Escape');
  assert.match(await heroBook.getAttribute('aria-label'),/^Hero dossier QA\./);
  assert.deepEqual(JSON.parse(values['guideedit.book.book-aria.region-lead']),
   {en:'Hero dossier QA.'});
  const oldField=await page.evaluate(()=>{
   const locale=window.PandoraUILocale;
   return locale.fieldKey(locale.bookFieldKey('Предыдущая страница'));
  });
  assert.match(oldField,/^ui\.label\.book-/);
  const previousCopy=ariaPanel.locator('[data-book-a11y-owner="previous"]');
  await previousCopy.dblclick();
  const previousInput=previousCopy.locator('[data-owner-text-field]');
  await previousInput.waitFor({state:'visible'});
  await previousInput.fill('Earlier chapter QA');
  await previousInput.press('Tab');
  await previousInput.waitFor({state:'detached',timeout:15000});
  await savedOverride('guideedit.book.'+oldField,{en:'Earlier chapter QA'});
  assert.equal(await heroBook.locator('[data-book-aria-action="previous"]')
   .getAttribute('aria-label'),'Earlier chapter QA');
  await heroBook.locator('[data-book-aria-action="next"]').click();
  assert.match(await heroBook.getAttribute('aria-label'),
   /^Hero dossier QA\. .*\. Chapter 2 of 6$/);
  assert.equal(await heroBook.locator('#ownerBookAccessibilityCopy').count(),1,
   'Book page change must preserve the single owner accessibility panel');

  // Source action names are NOT editable; only the reusable accessible
  // introductory verb is an authorial D1/CAS value.
  const itemAction=heroBook.locator('#ownerBookAccessibilityCopy '+
   '[data-book-a11y-owner="itemOpenPrefix"]');
  assert.equal(await itemAction.count(),1);
  await itemAction.dblclick();
  const itemActionInput=itemAction.locator('[data-owner-text-field]');
  await itemActionInput.waitFor({state:'visible'});
  await itemActionInput.fill('Open source item QA:');
  await itemActionInput.press('Tab');
  await itemActionInput.waitFor({state:'detached',timeout:15000});
  await savedOverride('guideedit.book.book-aria.item-open-prefix',
   {en:'Open source item QA:'});
  assert.equal(await itemAction.innerText(),'Open source item QA:');
  assert.match(await heroBook.getAttribute('aria-label'),
   /^Hero dossier QA\. .*\. Chapter 2 of 6$/);

  await page.locator('#locale [data-locale="ru"]').click();
  assert.match(await heroBook.getAttribute('aria-label'),
   /^Книга героя\. .*\. Страница 2 из 6$/);
  assert.equal(await heroBook.locator('[data-book-aria-action="previous"]')
   .getAttribute('aria-label'),'Предыдущая страница');
  console.log('Chromium #390 Book accessible D1 aliases and dynamic page index passed');

  assert.equal(writes.filter(x=>x.key==='guideedit.book.path.racial-branch').length,2);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.ok(Object.values(saved.points||{}).every(value=>Number(value)===0),
   'Editing RU/EN site text must not allocate any character skill points');
  assert.deepEqual(errors,[]);
  console.log('Chromium 0.648 Racial RU/EN D1, direct caption editing, unchanged points passed');
 }finally{resumeOriginSave?.();await context.close()}
}
