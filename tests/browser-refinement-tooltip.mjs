import assert from 'node:assert/strict';

// Actual DOM and click flow against the checked-in current-game snapshot.
// The visible item bonus is the whole part of +1.2 × grade; character DEF
// still carries fractional tenths until the final total is calculated.
const bonuses=[0,1,2,3,4,6,7,8,9,10,12];
async function runArmorRefinementTooltip(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.addInitScript(()=>{
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:1,gender:0,job:0,level:45,
   equipment:{5:{id:13041,name:'Железные поножи'}},
   refinements:{'5:13041':0}
  }));
 });
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>
   document.querySelector('#catalogStatus')?.textContent?.includes('предметов')&&
   document.querySelector('.equipment-slot[data-slot-index="5"].equipped'),null,
   {timeout:25000});
  await page.locator('.equipment-slot[data-slot-index="5"]').click();
  const panel=page.locator('#stagePicker');
  await panel.locator('.stage-rich-fields').waitFor({state:'visible'});
  for(let grade=0;grade<=10;grade++){
   await panel.locator('[data-grade="'+grade+'"]').click();
   await page.waitForFunction(level=>
    document.querySelector('#stagePicker [data-grade="'+level+'"]')?.getAttribute('aria-pressed')==='true',
    grade);
   const result=await panel.locator('.stage-rich-fields').evaluate(dl=>{
    const keys=[...dl.querySelectorAll('dt')];
    const idx=keys.findIndex(k=>k.textContent.trim()==='Защита');
    return idx>=0?dl.querySelectorAll('dd')[idx]?.textContent.trim():null;
   });
   assert.equal(result,grade?'12+'+bonuses[grade]:'12',
    'Actual leggings Properties page must show server defense increment at +'+grade);
  }
  // Even for +3, the exact character defense is 15.6 and displays 15,
  // while the item shows 12+3. No premature per-piece rounding assumptions.
  await panel.locator('[data-grade="3"]').click();
  // The portrait is intentionally hidden while the in-place equipment
  // picker is open. Close the Properties panel exactly as a user would.
  await panel.locator('.stage-picker-head button[aria-label="Закрыть настройку"]').click();
  await page.locator('#hero').click();
  await page.locator('#stageAttributes').waitFor({state:'visible'});
  const def=page.locator('#stageBookPanel .stage-result-tile').filter({hasText:'Защита'});
  assert.equal(await def.locator('strong').first().innerText(),'15');
  await page.locator('#stageAttributes .stage-book-close').click();
  await page.locator('#locale [data-locale="en"]').click();
  await page.locator('.equipment-slot[data-slot-index="5"]').click();
  const english=await panel.locator('.stage-rich-fields').evaluate(dl=>{
   const keys=[...dl.querySelectorAll('dt')];
   const idx=keys.findIndex(k=>k.textContent.trim()==='Defense');
   return idx>=0?dl.querySelectorAll('dd')[idx]?.textContent.trim():null;
  });
  assert.equal(english,'12+3','English item description must share the same formula');
  assert.deepEqual(errors,[]);
  console.log('Chromium forging display: +0..+10 properties and RU/EN confirmed');
 }finally{await context.close()}
}

// Published current-source equipment magic is an independent percentage
// channel. Exercise real grade controls and the rendered Book; it must not
// disappear behind an unchanged MATK result or be added to that result again.
async function runEquipmentMagicRefinement(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.addInitScript(()=>{
  if(localStorage.getItem('ps-build-studio.v1'))return;
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:1,gender:1,job:25,level:55,
   equipment:{0:{id:2824,name:'Разящий посох скелета'},
    3:{id:12605,name:'Золотистая астирская куртка'},
    5:{id:13034,name:'Рунные штаны'}},
   refinements:{'0:2824':0,'3:12605':0,'5:13034':10}
  }));
 });
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('.equipment-slot[data-slot-index="0"].equipped')
   .waitFor({state:'visible',timeout:25000});
  const book=page.locator('#stageAttributes'),panel=page.locator('#stagePicker');
  const openBook=async()=>{
   if(!await book.isVisible())await page.locator('#hero').click();
   await book.locator('[data-book-page="attack"]').click();
  };
  const assertMagic=async(value,english=false)=>{
   const row=book.locator('[data-chapter-stat="magicEquipment"]');
   await row.waitFor({state:'visible',timeout:10000});
   await page.waitForFunction(expected=>document.querySelector(
    '#stageAttributes [data-chapter-stat="magicEquipment"] strong')?.textContent===expected+'%',
    value,{timeout:10000});
   assert.equal(await row.count(),1);
   assert.equal(await row.locator('strong').innerText(),value+'%');
   assert.equal(await row.locator('.stage-chapter-label').innerText(),english?
    'Magic attack · equipment':'Магическая атака · экипировка');
   assert.equal(await book.locator('[data-chapter-stat="magicRefinement:13034:10"] strong')
    .innerText(),'5%','fire-only pants remain a separate source');
  };
  const changeGrade=async(slot,grade)=>{
   await book.locator('.stage-book-close').click();
   await page.locator('.equipment-slot[data-slot-index="'+slot+'"]').click();
   await panel.locator('[data-grade="'+grade+'"]').click();
   await page.waitForFunction(g=>document.querySelector(
    '#stagePicker [data-grade="'+g+'"]')?.getAttribute('aria-pressed')==='true',grade);
   await panel.locator('.stage-picker-head > button').click();
   await openBook();
  };
  await openBook();await assertMagic(15);
  await book.locator('[data-book-page="summary"]').click();
  const matk=()=>page.locator('#stageBookPanel .stage-result-tile').filter({hasText:/^(МАТК|MATK)/})
   .locator('strong').innerText();
  const baselineMatk=await matk();
  await book.locator('[data-book-page="attack"]').click();
  for(const [slot,grade,expected] of [[3,2,16],[0,2,17],[3,3,17],[3,4,18]]){
   await changeGrade(slot,grade);await assertMagic(expected);
   await book.locator('[data-book-page="summary"]').click();
   assert.equal(await matk(),baselineMatk,'generic source rate does not double-add to MATK');
   await book.locator('[data-book-page="attack"]').click();
  }
  await book.locator('.stage-book-close').click();
  await page.locator('#locale [data-locale="en"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  await openBook();await assertMagic(18,true);
  await page.setViewportSize({width:390,height:780});
  await assertMagic(18,true);
  const overflow=await page.evaluate(()=>Math.max(document.documentElement.scrollWidth,
   document.body.scrollWidth)-document.documentElement.clientWidth);
  assert.ok(overflow<=15,'equipment magic source row fits the narrow viewport: '+overflow);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('.equipment-slot[data-slot-index="0"].equipped')
   .waitFor({state:'visible',timeout:25000});
  await openBook();await assertMagic(18,true);
  assert.deepEqual(errors,[]);
  console.log('Chromium equipment magic refinement: staff + armor, sparse grades, separate fire source, RU/EN, MATK, narrow viewport and reload passed');
 }finally{await context.close()}
}

export async function runRefinementTooltipSmoke(browser,base){
 await runArmorRefinementTooltip(browser,base);
 await runEquipmentMagicRefinement(browser,base);
}
