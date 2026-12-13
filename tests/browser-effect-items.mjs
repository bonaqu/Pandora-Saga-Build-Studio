import assert from 'node:assert/strict';

// Actual encyclopedia category interactions with the verified bundled OS
// snapshot. All off-site requests are blocked; production D1 is read-only.
export async function runEffectItemsSmoke(browser,base){
 const context=await browser.newContext({viewport:{width:1280,height:900}});
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="utility"]').click();
  const select=page.locator('.wiki-effect-type');
  await page.locator('[data-wiki-record="50022"]').waitFor({state:'visible',timeout:20000});
  assert.equal(await select.inputValue(),'all');
  assert.equal(await page.locator('[data-wiki-record]').count(),67,
   '71 source IDs collapse to 67 distinct visible entries (four exact duplicates)');
  const selectGroup=async type=>{
   await select.selectOption(type);
   await page.waitForFunction(value=>
    document.querySelector('.wiki-effect-type')?.value===value,type);
  };
  await selectGroup('harmful');
  assert.equal(await page.locator('[data-wiki-record]').count(),2);
  await page.locator('[data-wiki-record="50022"]').click();
  assert.match(await page.locator('.wiki-harmful-consumable-note').innerText(),/«Яд»/);
  assert.match(await page.locator('.wiki-effect-usage').allInnerTexts().then(rows=>rows.join(' ')),
   /Создание яда/);
  assert.match(await page.locator('.wiki-effect-usage').allInnerTexts().then(rows=>rows.join(' ')),
   /Пустая бутыль/);
  assert.match(await page.locator('.wiki-effect-usage').allInnerTexts().then(rows=>rows.join(' ')),
   /Противоядие/);
  await page.locator('[data-wiki-record="50056"]').click();
  const poisonDetails=(await page.locator('.wiki-effect-usage').allInnerTexts()).join(' ');
  assert.match(poisonDetails,/Создание яда/);
  assert.match(poisonDetails,/Яд/);
  assert.match(poisonDetails,/Скороговорка/);
  assert.match(poisonDetails,/Похожее умение/);
  assert.match(poisonDetails,/×1/);
  assert.equal(await page.locator('a[href="#wiki/skill/500000004"]').count(),0,
   'Technical non-learnable skill must not clutter the item description');
  assert.doesNotMatch(await page.locator('.wiki-page').innerText(),
   /EP_[A-Z_]+|500000004|неизучаемая техническая/);
  await selectGroup('cure');
  assert.equal(await page.locator('[data-wiki-record]').count(),10);
  for(const id of ['50016','50057','50065'])
   assert.equal(await page.locator('[data-wiki-record="'+id+'"]').count(),1,id);
  await page.locator('[data-wiki-record="50016"]').click();
  assert.match(await page.locator('.wiki-effect-cure-note').innerText(),/один отрицательный эффект/);
  assert.match((await page.locator('.wiki-effect-usage').allInnerTexts()).join(' '),/Очищение/);
  await selectGroup('buff');
  assert.equal(await page.locator('[data-wiki-record]').count(),52);
  for(const id of ['50001','50014','50065','90005'])
   assert.equal(await page.locator('[data-wiki-record="'+id+'"]').count(),1,id);
  assert.equal(await page.locator('[data-wiki-record="50022"]').count(),0);
  await selectGroup('recovery');
  assert.equal(await page.locator('[data-wiki-record]').count(),20);
  for(const id of ['50001','50023','50061','50065'])
   assert.equal(await page.locator('[data-wiki-record="'+id+'"]').count(),1,id);
  assert.equal(await page.locator('[data-wiki-record="50014"]').count(),0);
  await selectGroup('other');
  assert.equal(await page.locator('[data-wiki-record]').count(),5);
  for(const id of ['50066','90021','90053'])
   assert.equal(await page.locator('[data-wiki-record="'+id+'"]').count(),1,id);
  // The detail panel is a modal and intentionally blocks the header.
  // Close it through the real UI before switching the site language.
  assert.equal(await page.locator('.wiki-effect-type option[value="review"]').count(),0,
   'An empty verification filter is a misleading interface control');
  await page.locator('#dockClose').click();
  await page.locator('#locale [data-locale="en"]').click();
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="utility"]').click();
  await page.locator('.wiki-effect-type').waitFor({state:'visible'});
  assert.equal(await page.locator('.wiki-effect-type option:checked').innerText(),'Other usable items');
  await page.locator('.wiki-effect-type').selectOption('other');
  assert.equal(await page.locator('.wiki-effect-type option:checked').innerText(),'Other usable items');
  await page.locator('.wiki-effect-type').selectOption('harmful');
  assert.equal(await page.locator('[data-wiki-record]').count(),2);
  await page.locator('[data-wiki-record="50022"]').click();
  assert.match(await page.locator('.wiki-harmful-consumable-note').innerText(),/Poison/);
  assert.doesNotMatch(await page.locator('.wiki-page').innerText(),
   /EP_[A-Z_]+|technical|catalogue|not verified/);
  await page.locator('#dockClose').click();
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="item"]').click();
  await page.locator('.wiki-controls input[type="search"]').click();
  await page.locator('.wiki-controls input[type="search"]').fill('Howling Sword');
  await page.locator('[data-wiki-record="422"]').click();
  const equipmentEffectText=await page.locator('.wiki-owner-effects').innerText();
  assert.equal(await page.locator('#detailContent .studio-owner-interface-editor').count(),0,
   'A normal visitor never sees the item caption editor');
  assert.equal(await page.locator('#detailContent [data-owner-copy-section="wiki.item.text"]').count(),0,
   'A public item has no owner-only inline edits');
  assert.equal(await page.locator('[data-owner-interface-key="obtainHeading"]').innerText(),
   'How to obtain');
  assert.match(equipmentEffectText,/Skill on hit/);
  assert.match(equipmentEffectText,/Tripped/);
  assert.doesNotMatch(equipmentEffectText,/500000015/);
  assert.equal(await page.locator('a[href="#wiki/skill/500000015"]').count(),1);
  await page.setViewportSize({width:390,height:780});
  const overflow=await page.evaluate(()=>
   Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-
   document.documentElement.clientWidth);
  assert.ok(overflow<=15,'Effect items overflow viewport: '+overflow);
  // Real NPC recipe cards: player copy is localized but no owner controls,
  // copy pencils or dangerous delete confirmations are exposed.
  await page.goto(base+'/#wiki/npc/131',{waitUntil:'domcontentloaded'});
  await page.locator('.wiki-trade-card').first().waitFor({state:'visible',timeout:20000});
  const publicNpc=page.locator('#detailContent');
  assert.equal(await publicNpc.locator('.studio-owner-interface-editor').count(),0);
  assert.equal(await publicNpc.locator('.wiki-trade-delete').count(),0);
  assert.equal(await publicNpc.locator('.wiki-trade-card').count(),52);
  const activeLanguage=await page.locator('html').getAttribute('lang');
  assert.equal(await publicNpc.locator('.wiki-trade-output small').first().innerText(),
   activeLanguage==='en'?'Receive':'Получить');
  assert.equal(await publicNpc.locator('.wiki-inline-search[role="textbox"]').getAttribute('data-placeholder'),
   activeLanguage==='en'?'Find an item or material…':'Найти предмет или материал…');
  // Player-side monster information stays numeric and localized, without
  // owner pencils, dangerous loot deletion, or a D1/editor hint.
  await page.goto(base+'/#wiki/monster/11101',{waitUntil:'domcontentloaded'});
  await page.locator('#detailContent .wiki-monster-stats').waitFor({state:'visible',timeout:20000});
  const publicMonster=page.locator('#detailContent');
  assert.equal(await publicMonster.locator('.studio-owner-interface-editor').count(),0);
  assert.equal(await publicMonster.locator('.wiki-loot-delete').count(),0);
  assert.ok(await publicMonster.locator('.wiki-loot-chip').count()>0);
  const monsterLang=await page.locator('html').getAttribute('lang');
  assert.equal(await publicMonster.locator('.wiki-monster-stat small').first().innerText(),
   monsterLang==='en'?'Level':'Уровень');
  assert.equal(await publicMonster.locator('[data-owner-interface-key="loot"]').first().innerText(),
   (monsterLang==='en'?'Dropped items':'Выпадающие предметы')+' · '+
    await publicMonster.locator('.wiki-loot-chip').count());
  await page.goto(base+'/#wiki/item/50001',{waitUntil:'domcontentloaded'});
  const coyote=page.locator('.wiki-source-group[data-source-group="sourceMonsters"] .wiki-source-token')
   .filter({has:page.locator('a.wiki-source-primary[href^="#wiki/monster/11101/"]')});
  await coyote.waitFor({state:'visible',timeout:20000});
  assert.equal(await coyote.locator('.wiki-source-chance').innerText(),'20%');
  assert.ok(await coyote.locator('.wiki-source-location').count()>=2,
   'The monster row keeps all confirmed source locations next to its chance');
  assert.equal(await page.locator('.wiki-source-group[data-source-group="sourceMonsters"] '+
   'a.wiki-source-primary[href^="#wiki/chest/"]').count(),0,
   'Independent chest probabilities stay outside the monster-drop group');
  const touch=await coyote.locator('a').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().height));
  assert.ok(touch.every(height=>height>=39),'Source and map links are comfortable phone touch targets');
  await page.setViewportSize({width:1280,height:900});
  const sourceColumns=await coyote.evaluate(node=>{
   const box=selector=>node.querySelector(selector).getBoundingClientRect();
   const name=box('.wiki-source-primary'),chance=box('.wiki-source-chance'),places=box('.wiki-source-locations');
   return {nameLeft:name.left,nameRight:name.right,chanceLeft:chance.left,chanceRight:chance.right,placesLeft:places.left};
  });
  assert.ok(sourceColumns.chanceLeft>=sourceColumns.nameRight&&
   sourceColumns.placesLeft>=sourceColumns.chanceRight,
  'Desktop sources align monster, exact chance and locations in separate columns');
  assert.deepEqual(errors,[]);
  console.log('Chromium effect items passed: negative/cure/positive/recovery/other, crafting, RU/EN and responsive');
 }finally{await context.close()}
}
