import assert from 'node:assert/strict';

// The item picker is exercised with the published source snapshot only.
// No game client, production D1, private account, or external request is used.
export async function runItemPropertiesArrow866Smoke(browser,base){
 for(const [lang,width] of [['ru',1280],['en',390]]){
  const context=await browser.newContext({viewport:{width,height:800}});
  await context.addInitScript(({lang})=>{
   localStorage.setItem('ps-build-lang',lang);
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({
    race:1,gender:0,job:7,level:45,name:'Arrow QA',
    stats:{},points:{},mastery:{},
    equipment:{5:{id:13041,name:'Железные поножи'}},
    socketCapacities:{'5:13041':2},
    souls:{},refinements:{},gems:{}
   }));
  },{lang});
  await context.route('**/*',route=>
   route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.locator('.equipment-slot[data-slot-index="5"]').click();
   const picker=page.locator('#stagePicker');
   const properties=picker.locator('[data-stage-tab="details"].chosen');
   await properties.waitFor({state:'visible',timeout:15000});
   const chooseGroup=picker.locator('.stage-rich-choose-group');
   const settings=picker.locator('.stage-rich-settings-group');
   const replacement=chooseGroup.locator('[data-stage-tab="choose"]');
   assert.equal(await replacement.count(),1);
   assert.equal((await replacement.innerText()).trim(),
    lang==='en'?'Choose another item':'Выбрать другую вещь');
   assert.equal(await settings.locator('[data-stage-tab="details"]').count(),1);
   assert.equal(await settings.locator('[data-stage-tab="souls"]').count(),1);
   // Showcase uses display:contents for the semantic groups. Measure the
   // clickable buttons, after the opening animation, rather than their wrappers.
   await picker.evaluate(el=>Promise.all(el.getAnimations().map(anim=>anim.finished)));
   const chooseBox=await replacement.boundingBox(),detailsBox=await properties.boundingBox();
   const soulsBox=await settings.locator('[data-stage-tab="souls"]').boundingBox();
   assert.ok(chooseBox&&detailsBox&&soulsBox);
   assert.ok(Math.abs(soulsBox.y-detailsBox.y)<2 && soulsBox.x>detailsBox.x+detailsBox.width,
    'Properties and Souls share one row without overlapping');
   if(chooseBox.width>detailsBox.width*1.5){
    assert.ok(width<=520&&detailsBox.y>=chooseBox.y+chooseBox.height-1,
     'Narrow picker gives the long replacement caption its own row');
    assert.ok(Math.abs(chooseBox.x-detailsBox.x)<2&&
     Math.abs(chooseBox.x+chooseBox.width-soulsBox.x-soulsBox.width)<2,
     'Both rows align on phones');
   }else{
    assert.ok(chooseBox.x+chooseBox.width<detailsBox.x,
     'Replacement is visually separated from settings');
    assert.ok(Math.abs(chooseBox.y-detailsBox.y)<2&&Math.abs(chooseBox.width-detailsBox.width)<2,
     'Showcase retains one compact row with equal tabs');
   }
   assert.equal(await replacement.evaluate(node=>{
    const label=node.querySelector('.stage-copy-caption')||node;
    return label.scrollWidth<=label.clientWidth+1;
   }),true,'Replacement caption must not be clipped horizontally');
   const settingsChildren=await settings.locator(':scope > *').count();
   assert.equal(settingsChildren,2,'Sockets share one settings group with Properties');
   const tabLine=await picker.locator('.stage-rich-tabs').boundingBox();
   const bodyBox=await picker.locator('.stage-rich-body').boundingBox();
   assert.ok(tabLine&&bodyBox);
   assert.ok(Math.abs(tabLine.x-bodyBox.x)<1,'Settings and details begin at the same edge');
   assert.ok(tabLine.width-bodyBox.width<=1,'Details never overflow past the tab row');
   if(width>520)assert.ok(soulsBox.x+soulsBox.width-detailsBox.x>chooseBox.width,
    'Desktop settings have room for the full localized Soul label');
   const soulDivider=await settings.locator('[data-stage-tab="souls"]').evaluate(
    element=>getComputedStyle(element.closest('.stage-action-edit-wrap')||element).borderLeftWidth);
   assert.notEqual(soulDivider,'0px','Properties and Souls have a visible separator');
   await picker.locator('[data-stage-tab="choose"]').click();
   const link=picker.locator('.stage-picker-mode-link');
   await link.waitFor({state:'visible',timeout:15000});
   assert.equal(await link.getAttribute('aria-label'),
    lang==='en'?'Go to properties':'Перейти к свойствам');
   assert.equal(await link.locator('svg[data-gear-icon="arrow-right"]').count(),1,
     'Forward shortcut must reuse the common right-facing SVG');
    assert.equal((await link.locator('.stage-picker-mode-caption').innerText()).trim(),
     lang==='en'?'Properties':'Свойства');
    assert.equal(await link.locator('svg path').first().getAttribute('d'),'M5 12h14',
     'Arrow shaft should point right');
    assert.equal(await link.locator('svg path').nth(1).getAttribute('d'),'M13 6l6 6-6 6',
     'Arrow tip must be inside the 24x24 SVG viewBox, not clipped');
    const tip=await link.locator('svg path').nth(1).evaluate(path=>{
     const {x,y,width,height}=path.getBBox();return{x,y,width,height}
    });
    assert.ok(tip.x>=0&&tip.y>=0&&tip.width>0&&tip.height>0&&
     tip.x+tip.width<=24&&tip.y+tip.height<=24,
     'Right arrowhead is visible inside the icon: '+JSON.stringify(tip));
   const unequip=picker.locator('.stage-picker-unequip');
   assert.equal(await unequip.count(),1);
   assert.equal(await unequip.locator('svg[data-gear-icon="remove"]').count(),1);
   assert.equal((await unequip.innerText()).trim(),lang==='en'?'Unequip item':'Снять предмет');
   assert.equal(await unequip.isEnabled(),true);
   assert.equal(await unequip.evaluate(el=>getComputedStyle(el).borderRadius),'4px');
   assert.equal(await link.getAttribute('title'),null,
    'No duplicate native tooltip on a self-explanatory arrow');
   await link.hover();
   await page.waitForTimeout(430);
   assert.equal(await page.locator('#stage-guide-tooltip:visible').count(),0,
    'Forward navigation must not create a duplicate guide popup');
   await link.click();
   await properties.waitFor({state:'visible',timeout:15000});
   assert.equal(await picker.locator('.stage-picker-slot-title').count(),1);
   // Cloak has no Soul-tab. Its two actions should share the row equally,
   // unlike the Soul-capable armor three-action layout.
   await page.locator('.equipment-slot[data-slot-index="7"]').click();
   const cloakPicker=page.locator('#stagePicker');
   const cloakChoices=cloakPicker.locator('[data-stage-choice]');
   assert.ok(await cloakChoices.count()>0,'Current catalog must offer a cloak');
   await cloakChoices.first().click();
   const simpleTabs=cloakPicker.locator('.stage-rich-tabs.no-souls');
   await simpleTabs.waitFor({state:'visible',timeout:10000});
   assert.equal(await simpleTabs.locator('.stage-rich-settings-group [data-stage-tab]').count(),1);
   const leftBox=await simpleTabs.locator('[data-stage-tab="choose"]').boundingBox();
   const rightBox=await simpleTabs.locator('[data-stage-tab="details"]').boundingBox();
   assert.ok(leftBox&&rightBox&&Math.abs(leftBox.width-rightBox.width)<2&&leftBox.x+leftBox.width<rightBox.x,
    'Without Souls, the two remaining actions share the row equally');
   const titleTabs=await simpleTabs.boundingBox();
   const detailsBody=await cloakPicker.locator('.stage-rich-body').boundingBox();
   assert.ok(Math.abs(titleTabs.x-detailsBody.x)<1);
   assert.ok(detailsBody.width<=titleTabs.width+1);
   await page.locator('.equipment-slot[data-slot-index="7"]').click({button:'right'});
   const cloakMenu=page.locator('.stage-gear-context-menu');
   assert.equal(await cloakMenu.locator('[data-gear-context-action="souls"]').isDisabled(),true);
   assert.match(await cloakMenu.locator('[data-gear-context-action="souls"]')
    .getAttribute('title'),lang==='en'?/no Soul sockets/i:/не поддерживает слоты душ/i);
   await page.keyboard.press('Escape');

   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('Chromium properties arrow 866: right-facing glyph, RU/EN, touch-width layout, no extra tooltip');
}
