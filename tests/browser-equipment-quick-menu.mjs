import assert from 'node:assert/strict';

async function fresh(browser,base,equipment,extras={},options={}){
 const context=await browser.newContext({viewport:options.viewport||{width:1366,height:900},
  ...(options.hasTouch?{hasTouch:true}:{})});
 await context.addInitScript(({equipment,extras,locale})=>{
  localStorage.setItem('ps-build-lang',locale);
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:3,gender:0,job:21,level:55,equipment,...extras
  }));
 },{equipment,extras,locale:options.locale||'ru'});
 await context.route('**/*',r=>r.request().url().startsWith(base+'/')?
  r.continue():r.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(locale=>document.documentElement.lang===locale&&
  Number(document.querySelector('[data-catalog-status-value="items"]')?.textContent?.replace(/[^0-9]/g,''))>0&&
  document.querySelectorAll('.equipment-slot').length===14,
  options.locale||'ru',{timeout:25000});
 // Gear rails are rendered before the mandatory startup dialog finishes.
 // Do not open a transient context menu until the native inert lock ends.
 await page.waitForFunction(()=>document.querySelector('#startupOverlay')?.hidden===true&&
  !document.querySelector('main')?.inert,null,{timeout:30000});
 return {page,context,errors};
}


async function keyboardEntry(browser,base,locale,width){
 const qa=await fresh(browser,base,{5:{id:13041,name:'Железные поножи'}},
  {socketCapacities:{'5:13041':2}},{locale,viewport:{width,height:900},hasTouch:width===390});
 try{
  const {page,errors}=qa,root=page.locator('#stagePicker');
  const pants=page.locator('.equipment-slot[data-slot-index="5"]');
  const weapon=page.locator('.equipment-slot[data-slot-index="0"]');
  const search=root.locator('.stage-picker-search-row input[type="search"]');
  const tab=mode=>root.locator('[data-stage-tab="'+mode+'"]');
  const active=async locator=>assert.equal(await locator.evaluate(el=>document.activeElement===el),true);
  const close=async rail=>{
   // A focus tooltip may consume the first Escape; keep that behavior.
   await page.keyboard.press('Escape');
   if(await root.isVisible()){
    assert.equal(await page.locator('#stage-guide-tooltip').isVisible(),false);
    await page.keyboard.press('Escape');
   }
   assert.equal(await root.isHidden(),true);await active(rail);
  };
  const draft=await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1'));
  if(width===390)await weapon.tap();else await weapon.click();
  await search.waitFor({state:'visible'});
  assert.equal(await search.evaluate(el=>document.activeElement===el),false);
  await root.locator('.stage-picker-head>button:last-child').click();
  assert.equal(await root.isHidden(),true);
  await weapon.focus();await page.keyboard.press('Enter');await active(search);
  await search.fill('QA_NO_MATCH_1118');await page.keyboard.press('Escape');
  assert.equal(await search.inputValue(),'');await active(search);await close(weapon);
  // Do not repair focus via locator.press or focus on a newly mounted tab.
  await pants.focus();await page.keyboard.press('Space');await active(tab('details'));
  await page.keyboard.press('Tab');await active(tab('souls'));
  await page.keyboard.press('Enter');await active(tab('souls'));
  assert.equal(await tab('souls').getAttribute('aria-pressed'),'true');
  assert.equal(await root.locator('[data-socket-index]').count(),2);await close(pants);
  await pants.focus();await page.keyboard.press('Shift+F10');
  const menu=page.locator('.stage-gear-context-menu');
  await menu.waitFor({state:'visible'});await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');assert.equal(await menu.count(),0);await active(tab('details'));
  await tab('choose').focus();await page.keyboard.press('Enter');await active(search);
  await root.locator('.stage-picker-mode-link').focus();
  await page.keyboard.press('Enter');await active(tab('details'));
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('ps-studio-navigation.v2')).slotView),'details');
  await close(pants);
  assert.equal(await page.evaluate(()=>localStorage.getItem('ps-build-studio.v1')),draft,
   'Navigation alone must not mutate the hero');
  // Count actual picker replacement during a real keyboard equip.
  await weapon.focus();await page.keyboard.press('Enter');await active(search);
  const choice=root.locator('[data-stage-choice]').first();
  await choice.waitFor({state:'visible'});const id=await choice.getAttribute('data-stage-choice');
  await root.evaluate(el=>{
   const original=el.replaceChildren;window.__qaGearPickerRebuilds=0;
   el.replaceChildren=function(...args){
    window.__qaGearPickerRebuilds++;return original.apply(this,args);
   };
  });
  await choice.focus();await page.keyboard.press('Enter');await active(tab('details'));
  assert.equal(await page.evaluate(()=>window.__qaGearPickerRebuilds),1);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.equal(String(saved.equipment[0]?.id),id);assert.equal(Number(saved.equipment[5]?.id),13041);
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('ps-studio-navigation.v2')).slotView),'details');
  // Removing through the picker must retain keyboard focus and save navigation,
  // not merely remove the item from the in-memory rail.
  await tab('choose').focus();await page.keyboard.press('Enter');await active(search);
  await root.locator('.stage-picker-unequip').focus();await page.keyboard.press('Enter');
  await active(search);
  const removed=await page.evaluate(()=>({
   draft:JSON.parse(localStorage.getItem('ps-build-studio.v1')),
   view:JSON.parse(sessionStorage.getItem('ps-studio-navigation.v2'))
  }));
  assert.equal(removed.draft.equipment[0],undefined);
  assert.equal(Number(removed.draft.equipment[5]?.id),13041);
  assert.equal(removed.view.slotOpen,true);assert.equal(removed.view.slotView,'choose');
  await close(weapon);assert.deepEqual(errors,[]);
  console.log('Chromium gear keyboard 1118/1119 '+locale+' '+width+': auto-open, context, mode, native Escape, one equip render and touch focus passed');
 }finally{await qa.context.close()}
}

async function showcase(browser,base){
 const {context,page,errors}=await fresh(browser,base,{},{},{viewport:{width:1920,height:900}});
 try{
  const root=page.locator('#stagePicker');
  const weapon=page.locator('.equipment-slot[data-slot-index="0"]');
  const view=()=>root.getAttribute('data-view');
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  const fit=async()=>{
   const geometry=await root.evaluate(panel=>{
    const rect=panel.getBoundingClientRect(),doc=document.documentElement;
    return {center:Math.round(rect.left+rect.width/2),height:doc.scrollHeight,
     inside:rect.top>=0&&rect.bottom<=innerHeight&&panel.scrollWidth<=panel.clientWidth+1&&
      panel.scrollHeight<=panel.clientHeight+1&&
      [...document.querySelectorAll('.equipment-slot')].every(node=>{
       const b=node.getBoundingClientRect();
       return b.top>=0&&b.bottom<=innerHeight&&(b.right<=rect.left||b.left>=rect.right);
      })};
   });
   assert.deepEqual(geometry,{center:960,height:900,inside:true});
  };
  await weapon.click();
  assert.equal(await view(),'choose');
  await root.evaluate(el=>Promise.all(el.getAnimations().map(anim=>anim.finished)));
  await fit();
  const choices=root.locator('[data-stage-choice]');
  await root.locator('.showcase-sort').selectOption('level');
  const item=choices.first(),id=await item.getAttribute('data-stage-choice');
  await item.click();
  assert.equal(String((await read()).equipment[0].id),id,'One click equips the card');
  assert.equal(await view(),'details');
  assert.equal(await root.locator('.stage-picker-foot button').count(),1);
  assert.equal(await root.locator('.stage-picker-foot .stage-picker-unequip').count(),1);
  assert.ok(await root.locator('.seal').evaluate(el=>el.offsetWidth>57));
  await fit();
  await root.locator('[data-stage-tab="choose"]').click();
  const another=root.locator('[data-stage-choice]:not([data-stage-choice="'+id+'"])').first();
  const second=await another.getAttribute('data-stage-choice');
  await another.focus();
  await root.locator('[data-apply-item]').click();
  assert.equal(String((await read()).equipment[0].id),second,'Equip button applies the preview');
  await root.locator('[data-socket-capacity="3"]').click();
  assert.equal(await root.locator('.stage-rich-sockets,.showcase-fill').count(),0);
  await root.locator('[data-stage-tab="souls"]').click();
  await root.locator('[data-socket-index="2"]').click();
  assert.equal(await root.locator('[data-apply-soul]').count(),0);
  assert.equal(await view(),'souls');
  await fit();
  const cards=root.locator('.stage-rich-result');
  await cards.first().click();
  const first=(await read()).souls[0][2];
  assert.ok(first?.id);
  assert.equal(await cards.first().getAttribute('aria-pressed'),'true');
  await cards.first().click();
  assert.deepEqual((await read()).souls[0][2],first,'Repeated click keeps the installed Soul');
  await cards.nth(1).click();
  const replaced=(await read()).souls[0];
  assert.ok(!replaced[0]&&!replaced[1]&&replaced[2].id!==first.id);
  await root.locator('[data-stage-tab="details"]').click();
  assert.ok(await root.locator('[data-socket-capacity="2"]').isDisabled());
  assert.equal(await root.locator('.stage-rich-sockets,.showcase-fill,.showcase-orb').count(),0);
  await root.locator('.stage-picker-head>button:last-child').click();
  await page.locator('.showcase-exit').waitFor({state:'detached'});
  await page.emulateMedia({reducedMotion:'reduce'});
  await weapon.click();
  assert.equal(await view(),'details');
  assert.equal(await root.evaluate(el=>el.getAnimations().length),0);
  await root.locator('.stage-picker-head>button:last-child').click();
  assert.equal(await page.locator('.showcase-exit').count(),0);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
}


export async function runEquipmentQuickMenuSmoke(browser,base){
 await showcase(browser,base);
 for(const locale of ['ru','en'])for(const width of [1366,390])
  await keyboardEntry(browser,base,locale,width);
 const first=await fresh(browser,base,{
  5:{id:13041,name:'Железные поножи'},
  11:{id:21001,name:'Пояс'}
 },{
  socketCapacities:{'5:13041':2,'11:21001':0},
  refinements:{'5:13041':3},gems:{'5:13041':{element:'fire'}},
  souls:{5:[{id:103001,name:'Душа'}]},soulOwners:{5:'13041'}
 });
 try{
  const {page,errors}=first;
  const pants=page.locator('.equipment-slot[data-slot-index="5"]');
  const belt=page.locator('.equipment-slot[data-slot-index="11"]');
  const menu=page.locator('.stage-gear-context-menu[role="menu"]');
  const action=id=>menu.locator('[data-gear-context-action="'+id+'"]');
  // A sibling previous/next slot navigation now precedes the close action.
  // "button.first()" would navigate instead of actually closing the picker.
  const closeSettings=async()=>{
   await page.locator('#stagePicker .stage-picker-head > button').click();
   assert.equal(await page.locator('#stagePicker').isHidden(),true,
    'Closing an item view must not accidentally activate neighbouring-slot navigation');
  };
  // The actual mouse right-click is still tested. Drain any pending
  // Playwright auto-scroll/scroll events before opening the transient menu:
  // the app intentionally closes a menu when its anchor moves.
  const right=async locator=>{
   await locator.scrollIntoViewIfNeeded();
   await locator.evaluate(()=>new Promise(resolve=>
    requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   await locator.click({button:'right'});
  };
  const emptyWeapon=page.locator('.equipment-slot[data-slot-index="0"]');
  await right(emptyWeapon);
  await menu.waitFor({state:'visible'});
  assert.equal(await menu.locator('[role="menuitem"]').count(),1);
  assert.equal((await action('choose').innerText()).trim(),'Выбрать вещь');
   assert.equal(await action('choose').locator('svg[data-gear-icon="choose"]').count(),1);
  await action('choose').click();
  assert.equal(await page.locator('#stagePicker .stage-picker-list').isVisible(),true);
  await page.locator('#stagePicker .stage-picker-head button[aria-label="Закрыть выбор"]').click();

  await right(pants);
  await menu.waitFor({state:'visible'});
  assert.equal(await menu.locator('[role="menuitem"]').count(),4);
  assert.deepEqual(await menu.locator('[role="menuitem"]').allTextContents(),
   ['Выбрать другую вещь','Свойства','Управление душами','Снять вещь']);
  const icon=async id=>action(id).locator('.stage-gear-context-icon svg').getAttribute('data-gear-icon');
   assert.equal(await icon('properties'),'details');
   assert.equal(await icon('souls'),'souls');
   assert.equal(await icon('replace'),'choose');
  assert.equal(await action('souls').isEnabled(),true);
  const bounds=await menu.boundingBox();
  assert.ok(bounds.x>=7&&bounds.x+bounds.width<=1366-7,
   'Context menu overlaps right screen edge: '+JSON.stringify(bounds));
  assert.ok(bounds.y>=7&&bounds.y+bounds.height<=900-7,
   'Context menu overlaps bottom screen edge: '+JSON.stringify(bounds));
  const contextPropertiesIcon=await icon('properties');
  const contextSoulsIcon=await icon('souls');
  await action('properties').click();
  assert.equal(await menu.count(),0);
  const tabIcon=async name=>page.locator('#stagePicker [data-stage-tab="'+name+'"]')
    .locator('.stage-tab-symbol svg,.stage-action-glyph svg').getAttribute('data-gear-icon');
  assert.equal(await tabIcon('details'),contextPropertiesIcon,
   'Properties menu glyph must match Properties tab');
  assert.equal(await tabIcon('souls'),contextSoulsIcon,
    'Manage Souls SVG must match its context menu action');
   assert.equal((await page.locator('#stagePicker [data-stage-tab="souls"]').innerText()).trim(),
    'Управление душами');
   assert.equal((await page.locator('#stagePicker [data-stage-tab="choose"]').innerText()).trim(),
    'Выбрать другую вещь');
  assert.equal(await page.locator('#stagePicker [data-stage-tab="details"]')
   .getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#stagePicker .stage-rich-settings-group')
   .getAttribute('aria-label'),'Свойства предмета');
  assert.equal(await page.locator('#stagePicker .stage-rich-fields dd[data-soul-fill]')
   .innerText(),'1/2');
  // The original renderer accidentally attached the help popup to the DOM root.
  const chooseTab=page.locator('#stagePicker [data-stage-tab="choose"]');
  const soulsTab=page.locator('#stagePicker [data-stage-tab="souls"]');
  const guide=page.locator('#stage-guide-tooltip');
  assert.equal(await chooseTab.getAttribute('aria-description'),
   'Выбрать или сменить предмет в этом слоте.');
  assert.equal(await chooseTab.getAttribute('data-guide-hint'),
   'Выбрать или сменить предмет в этом слоте.');
  await page.mouse.move(2,2);
  await chooseTab.hover();
  await guide.waitFor({state:'visible',timeout:5000});
  assert.equal((await guide.innerText()).trim(),'Выбрать или сменить предмет в этом слоте.');
  assert.match(await chooseTab.getAttribute('aria-describedby'),/stage-guide-tooltip/);
  await page.keyboard.press('Escape');
  await guide.waitFor({state:'hidden'});
  assert.equal(await chooseTab.getAttribute('aria-describedby'),null);
  assert.equal(await page.locator('#stagePicker [data-stage-tab="details"]')
   .getAttribute('aria-pressed'),'true','Escape must keep Properties open');
  await page.mouse.move(2,2);
  await soulsTab.hover();
  await guide.waitFor({state:'visible',timeout:5000});
  assert.equal((await guide.innerText()).trim(),'Вставить, заменить или снять душу.');
  await page.mouse.move(2,2);
  await guide.waitFor({state:'hidden'});
  await closeSettings();

  await right(pants);
  await action('souls').click();
  assert.equal(await page.locator('#stagePicker [data-stage-tab="souls"]')
   .getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#stagePicker [data-socket-index]').count(),2);
  assert.match(await page.locator('#stagePicker [data-socket-index="0"]')
   .getAttribute('aria-label'),/^Слот души 1: /,
   'A Soul source name must not replace the immutable socket number');
  const soulInput=page.locator('#stagePicker [data-soul-query]');
  assert.equal(await soulInput.getAttribute('autocomplete'),'none');
  assert.equal(await soulInput.getAttribute('data-lpignore'),'true');
  await soulInput.fill('bonaqu');
  assert.equal(await soulInput.inputValue(),'bonaqu','Ordinary Soul search remains editable');
  await closeSettings();

  await pants.focus();
  await pants.press('Shift+F10');
  await menu.waitFor({state:'visible'});
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.gearContextAction),
   'properties','Keyboard ArrowDown selects Properties after Choose item');
  await page.keyboard.press('Escape');
  assert.equal(await menu.count(),0);
  assert.equal(await pants.evaluate(el=>document.activeElement===el),true,
   'Escape returns focus to the equipped slot without opening Properties');

  await right(pants);
  await action('replace').click();
  assert.equal(await page.locator('#stagePicker .stage-picker-list').isVisible(),true);
  assert.equal(await page.locator('#stagePicker .stage-picker-unequip svg[data-gear-icon="remove"]').count(),1,
   'Catalog picker unequip uses the same shared vector as the context menu');
  assert.equal(await page.locator('.equipment-slot[data-slot-index="5"].equipped').count(),1);
  await page.locator('#stagePicker .stage-picker-head button[aria-label="Закрыть выбор"]').click();

  await right(belt);
  await menu.waitFor({state:'visible'});
  assert.equal(await action('souls').isEnabled(),true,
   'Zero socket capacity must not block the Soul-tab explanation');
  await action('souls').click();
  assert.equal(await page.locator('#stagePicker [data-stage-tab="souls"]')
   .getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('#stagePicker [data-soul-unavailable="zero"]')
   .innerText(),/пояса.*0 слотов/i);
  assert.equal(await page.locator('#stagePicker [data-socket-index]').count(),0,
   'Zero sockets cannot insert Souls');
  await closeSettings();
  assert.equal(await menu.count(),0,'Soul-tab navigation closes the context menu');

  await page.locator('#locale [data-locale="en"]').click();
  // The document lang changes before the equipment rail finishes its
  // localized rerender. Only click the new belt when its real accessible
  // label reflects EN; otherwise a detached old rail can lose contextmenu.
  await page.waitForFunction(()=>document.documentElement.lang==='en'&&
   document.querySelector('.equipment-slot[data-slot-index="11"]')
    ?.getAttribute('aria-label')?.startsWith('Belt · '),
   null,{timeout:15000});
  await right(belt);
  await menu.waitFor({state:'visible',timeout:5000});
  assert.match(await action('properties').innerText(),/Properties/);
  const scrollState=await page.evaluate(()=>{
   const anchor=document.querySelector('.equipment-slot[data-slot-index="11"]');
   document.dispatchEvent(new Event('scroll'));
   const retained=Boolean(document.querySelector('.stage-gear-context-menu'));
   anchor.style.transform='translateY(4px)';
   document.dispatchEvent(new Event('scroll'));
   const dismissed=!document.querySelector('.stage-gear-context-menu');
   anchor.style.transform='';
   return {retained,dismissed};
  });
  assert.deepEqual(scrollState,{retained:true,dismissed:true},
   'Unrelated scrolling retains context menu, moved anchor safely dismisses it');
  await right(belt);
  await menu.waitFor({state:'visible',timeout:5000});
  assert.match(await action('souls').innerText(),/Manage Souls/);
  assert.match(await action('replace').innerText(),/Choose another item/);
  assert.match(await action('remove').innerText(),/Unequip item/);
  await page.keyboard.press('Escape');

  await right(pants);
  await menu.waitFor({state:'visible'});
  await action('souls').click();
  assert.equal(await page.locator('#stagePicker .stage-rich-settings-group')
   .getAttribute('aria-label'),'Item properties');
  const englishSoulLabel=await page.locator('#stagePicker [data-socket-index="0"]')
   .getAttribute('aria-label');
  assert.match(englishSoulLabel,/^Soul slot 1: /,
   'English accessible socket name uses current interface language');
  assert.doesNotMatch(englishSoulLabel,/103001/,
   'Game IDs are never exposed as Soul names');
  await closeSettings();
  await right(pants);
  await menu.waitFor({state:'visible'});
  // Removal has a real accessible keyboard path; using End+Enter avoids
  // Playwright's auto-scroll detaching this transient, viewport-fixed menu.
  await page.keyboard.press('End');
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.gearContextAction),
   'remove');
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>!document.querySelector(
   '.equipment-slot[data-slot-index="5"]')?.classList.contains('equipped'));
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.equal(saved.equipment[5],undefined);
  assert.equal(saved.souls?.[5],undefined,
   'Unequipping via context menu must use normal Soul cleanup logic');
  assert.equal(saved.equipment[11]?.id,21001,'Other worn items remain untouched');
  for(const key of ['refinements','gems','socketCapacities'])
   assert.equal(saved[key]?.['5:13041'],undefined,
    'Unequipped copy must discard '+key);
  await right(page.locator('.equipment-slot[data-slot-index="5"]'));
  await menu.waitFor({state:'visible'});
  assert.equal(await menu.locator('[role="menuitem"]').count(),1);
  assert.match(await action('choose').innerText(),/Choose item/);
  await action('choose').click();
  assert.equal(await page.locator('#stagePicker .stage-picker-list').isVisible(),true);
  const original=page.locator('#stagePicker [data-stage-choice="13041"]');
  if(await original.count()){
   await original.click();
   const now=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
   assert.equal(Number(now.equipment[5]?.id),13041);
   assert.equal(now.refinements?.['5:13041'],undefined);
   assert.equal(now.gems?.['5:13041'],undefined);
   assert.equal(now.socketCapacities?.['5:13041'],undefined);
   assert.equal(now.souls?.[5],undefined);
  }
  assert.deepEqual(errors,[]);
  console.log('Chromium quick gear menu passed: left/right, four actions, keyboard, RU/EN and Soul cleanup');
 }finally{await first.context.close()}

 // A projected leg slot represents one actual piece of armor; menu operations
 // must modify its owning armor slot, not invent a duplicated leg item.
 const outfit=await fresh(browser,base,{
  3:{id:12616,name:'Зеленое астирское платье'}
 });
 try{
  const {page,errors}=outfit;
  const legs=page.locator('.equipment-slot[data-slot-index="5"]');
  assert.match(await legs.getAttribute('class'),/shared-outfit/);
  await legs.click({button:'right'});
  const menu=page.locator('.stage-gear-context-menu');
  await menu.waitFor({state:'visible'});
  await menu.locator('[data-gear-context-action="properties"]').click();
  assert.match(await page.locator('#stagePicker .stage-picker-head strong').innerText(),/Броня/);
  await page.locator('#stagePicker .stage-picker-head > button').click();
  assert.equal(await page.locator('#stagePicker').isHidden(),true);
  await legs.click({button:'right'});
  await menu.locator('[data-gear-context-action="replace"]').click();
  assert.equal(await page.locator('#stagePicker .stage-picker-list').isVisible(),true,
   'Replacing projected pants still opens the pants catalog');
  await page.locator('#stagePicker .stage-picker-head button[aria-label="Закрыть выбор"]').click();
  await legs.click({button:'right'});
  await menu.waitFor({state:'visible'});
  await page.keyboard.press('End');
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.gearContextAction),
   'remove','One-piece outfit menu must expose a keyboard accessible remove action');
  await page.keyboard.press('Enter');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.equal(saved.equipment[3],undefined,'Removing projected garment removes real armor');
  assert.equal(saved.equipment[5],undefined,'No phantom pants are ever persisted');
  assert.deepEqual(errors,[]);
  console.log('Chromium one-piece garment context menu passed: owner slot, replace and unequip');
 }finally{await outfit.context.close()}
}
