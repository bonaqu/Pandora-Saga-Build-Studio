import assert from 'node:assert/strict';
export async function runFutureGearSmoke(browser,base){
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 await context.addInitScript(()=>{
  if(sessionStorage.getItem('future-gear-boot'))return;
  sessionStorage.setItem('future-gear-boot','1');
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:1,gender:0,job:0,level:45,equipment:{},
   // An older/imported snapshot can contain keys for an unequipped item.
   refinements:{'0:422':8},gems:{'0:422':{type:'physical',element:'fire'}},
   socketCapacities:{'0:422':3}
  }));
 });
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
  route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  // Wait until the mandatory D1 modal actually releases native inert.
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.locator('.equipment-slot[data-slot-index="0"]').click();
  const search=page.locator('#stagePicker input[type="search"]');
  await search.waitFor({state:'visible',timeout:20000});
  await search.fill('меч Рычащий');
  const future=page.locator('#stagePicker .stage-picker-item.future');
  await future.waitFor({state:'visible',timeout:20000});
  assert.match(await future.getAttribute('aria-label'),/Будет доступен с 53 уровня/);
  assert.match(await future.innerText(),/Уровень 53 · Слоты: 0/);
  assert.match(await future.locator('.stage-picker-future').innerText(),/С 53 ур\./,
   'Future equipment keeps a short but clear visible level requirement');
  await future.click();
  const weapon=page.locator('.equipment-slot[data-slot-index="0"]');
  await weapon.waitFor({state:'visible'});
  assert.match(await weapon.getAttribute('class'),/unavailable/);
  await page.locator('#level').evaluate(el=>{
   el.value='53';el.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.waitForFunction(()=>document.querySelector('#originLevelNumber')?.value==='53'&&
   !document.querySelector('.equipment-slot[data-slot-index="0"].unavailable'),null,{timeout:20000});
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.equal(saved.equipment[0].id,422);
  for(const key of ['refinements','gems','socketCapacities'])
   assert.equal(saved[key]?.['0:422'],undefined,'New copy must not inherit orphan '+key);
  assert.equal(await page.locator('#stagePicker [data-grade="0"]').getAttribute('aria-pressed'),'true');
  // The alternate-language gear picker must still search the real Russian
  // source name after switching to the verified English UI.
  await page.locator('#locale [data-locale="en"]').click();
  await page.locator('#locale [data-locale="en"][aria-pressed="true"]')
   .waitFor({state:'visible',timeout:20000});
  await page.locator('.equipment-slot[data-slot-index="0"]').click();
  // An occupied slot starts on Properties, not Choose: use the visible
  // existing tabs instead of expecting a hidden search input.
  await page.locator('#stagePicker [data-stage-tab="choose"]').click();
  const englishPicker=page.locator('#stagePicker input[type="search"]');
  await englishPicker.waitFor({state:'visible',timeout:20000});
  await englishPicker.fill('меч Рычащий');
  const sameItem=page.locator('#stagePicker [data-stage-choice="422"]');
  await sameItem.waitFor({state:'visible',timeout:20000});
  // Confirm that normal same-item reselect is NOT a fresh physical copy.
  await sameItem.click();
  await page.locator('#stagePicker [data-grade="4"]').click();
  await page.locator('#stagePicker [data-enchant-value="ice"]').click();
  const beforeSame=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  await page.locator('#stagePicker [data-stage-tab="choose"]').click();
  await englishPicker.fill('меч Рычащий');
  await sameItem.click();
  const afterSame=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.equal(afterSame.refinements['0:422'],4);
  assert.deepEqual(afterSame.gems,beforeSame.gems);
  assert.deepEqual(afterSame.socketCapacities,beforeSame.socketCapacities);
  assert.deepEqual(afterSame.souls,beforeSame.souls);
  assert.deepEqual(errors,[]);
  console.log('Chromium future gear passed: level-53 sword planned at 45, automatically available at 53');
 }finally{await context.close()}
}
