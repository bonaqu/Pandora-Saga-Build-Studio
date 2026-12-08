import assert from 'node:assert/strict';

// A real catalog fire sword, equipped to a level-45 Warrior, not a fake
// invented item or an unverified game-client observation.
async function runFire(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.addInitScript(()=>{
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:1,gender:0,job:0,level:45,
   equipment:{0:{id:252,name:'Огненный меч пламени'}},
   refinements:{'0:252':7},
   gems:{'0:252':{type:'physical',element:'fire'}}
  }));
 });
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  const slot=page.locator('.equipment-slot[data-slot-index="0"].equipped');
  await slot.waitFor({state:'visible',timeout:25000});
  assert.equal(await page.locator('.stage-elemental-proc').count(),0,
   'No unexplained star badge belongs on the hero rail');
  await slot.click();
  const panel=page.locator('#stagePicker');
  await panel.locator('.stage-rich-fields').waitFor({state:'visible'});
  const activeEffect=async()=>panel.locator('.stage-rich-fields').evaluate(dl=>{
   const headings=[...dl.querySelectorAll('dt')];
   const values=[...dl.querySelectorAll('dd')];
   const at=headings.findIndex(node=>['Особый эффект','Special effect']
    .includes(node.textContent.trim()));
   return at<0?null:values[at]?.textContent.trim()||null;
  });
  assert.equal(await activeEffect(),'Пламя феникса');
  const glyph=async name=>panel.locator('[data-stage-tab="'+name+'"]')
    .locator('svg[data-gear-icon]').getAttribute('data-gear-icon');
   assert.equal(await glyph('choose'),'choose');
   assert.equal(await glyph('souls'),'souls');
  await panel.locator('[data-grade="6"]').click();
  assert.equal(await activeEffect(),null,'+6 is below the fire effect gate');
  await panel.locator('[data-grade="7"]').click();
  assert.equal(await activeEffect(),'Пламя феникса');
  await panel.locator('[data-enchant-key="element"][data-enchant-value="ice"]').click();
  assert.equal(await activeEffect(),null,'Changing fire to ice deactivates Phoenix');
  await panel.locator('[data-enchant-key="element"][data-enchant-value="fire"]').click();
  assert.equal(await activeEffect(),'Пламя феникса');
  await page.locator('#locale [data-locale="en"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==='en',null,{timeout:20000});
  await page.waitForFunction(()=>[...document.querySelectorAll('#stagePicker .stage-rich-fields dd')]
   .some(node=>node.textContent.trim()==='Phoenix Flame'),null,{timeout:20000});
  assert.equal(await activeEffect(),'Phoenix Flame','English item status has its own label');
  assert.equal(await page.locator('.stage-elemental-proc').count(),0);
  assert.deepEqual(errors,[],'Unexpected browser exceptions');
  console.log('Chromium conditional fire UX: grade, element and RU/EN status passed');
 }finally{await context.close()}
}

async function runFrost(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.addInitScript(()=>{
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:1,gender:0,job:22,level:45,
   equipment:{0:{id:2651,name:'Морозный жезл'}},
   refinements:{'0:2651':7},gems:{'0:2651':{type:'physical',element:'ice'}}
  }));
 });
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  const slot=page.locator('.equipment-slot[data-slot-index="0"].equipped');
  await slot.waitFor({state:'visible',timeout:25000});await slot.click();
  const panel=page.locator('#stagePicker');
  const assertEffect=async expected=>{
   await page.waitForFunction(expected=>{
    const dl=document.querySelector('#stagePicker .stage-rich-fields');
    if(!dl)return false;
    const heads=[...dl.querySelectorAll('dt')],values=[...dl.querySelectorAll('dd')];
    const index=heads.findIndex(n=>['Особый эффект','Special effect'].includes(n.textContent.trim()));
    const found=index<0?null:values[index]?.textContent.trim();
    return found===expected;
   },expected,{timeout:15000});
  };
  await assertEffect('Шанс заморозки при ударе: 3%');
  await panel.locator('[data-grade="6"]').click();await assertEffect(null);
  await panel.locator('[data-grade="10"]').click();
  await assertEffect('Шанс заморозки при ударе: 3%');
  await panel.locator('[data-enchant-key="element"][data-enchant-value="fire"]').click();
  await assertEffect(null);
  await panel.locator('[data-enchant-key="element"][data-enchant-value="ice"]').click();
  await assertEffect('Шанс заморозки при ударе: 3%');
  await page.locator('#locale [data-locale="en"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  await assertEffect('Chance to freeze on hit: 3%');
  await panel.locator('.stage-picker-head > button').click();
  const book=page.locator('#stageAttributes');
  if(!await book.isVisible())await page.locator('#hero').click();
  await book.locator('[data-book-page="attack"]').click();
  const row=book.locator('[data-weapon-condition="ice-freeze"]');
  await row.waitFor({state:'visible'});
  assert.equal((await row.innerText()).trim(),'Chance to freeze on hit: 3%');
  assert.match(await book.locator('.stage-active-elemental').innerText(),/Ice \+10/);
  assert.deepEqual(errors,[]);
  console.log('Chromium conditional ice UX: +6/+7/+10, element, RU/EN, Hero Book');
 }finally{await context.close()}
}

async function runLightShield(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.addInitScript(()=>{
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:1,gender:0,job:16,level:45,
   equipment:{1:{id:17033,name:'Щит света'}},
   refinements:{'1:17033':7},gems:{'1:17033':{type:'physical',element:'light'}}
  }));
 });
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  const slot=page.locator('.equipment-slot[data-slot-index="1"].equipped');
  await slot.waitFor({state:'visible',timeout:25000});
  const panel=page.locator('#stagePicker'),book=page.locator('#stageAttributes');
  const showSummary=async expected=>{
   if(await panel.isVisible())await panel.locator('.stage-picker-head > button').click();
   if(!await book.isVisible())await page.locator('#hero').click();
   await book.locator('[data-book-page="summary"]').click();
   await page.waitForFunction(expected=>{
    const row=[...document.querySelectorAll('#stageBookPanel .stage-result-tile')]
     .find(n=>['Леч. умениями','Skill healing'].includes(n.querySelector('span')?.textContent?.trim()));
    return row?.querySelector('strong')?.textContent?.trim()===expected+'%';
   },expected,{timeout:15000});
  };
  const change=async(selector,expected)=>{
   await slot.click();
   await panel.locator('.stage-rich-fields').waitFor({state:'visible'});
   await panel.locator(selector).click();
   await showSummary(expected);
  };
  await showSummary(100);
  await change('[data-grade="8"]',110);
  await change('[data-enchant-key="element"][data-enchant-value="dark"]',100);
  await change('[data-enchant-key="element"][data-enchant-value="light"]',110);
  await change('[data-grade="10"]',110);
  await page.locator('#locale [data-locale="en"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  await showSummary(110);
  await change('[data-grade="7"]',100);
  assert.deepEqual(errors,[]);
  console.log('Chromium conditional Light Shield: conservative +8, exact gem, RU/EN live summary');
 }finally{await context.close()}
}

export async function runConditionalFire867Smoke(browser,base){
 await runFire(browser,base);
 await runFrost(browser,base);
 await runLightShield(browser,base);
}
