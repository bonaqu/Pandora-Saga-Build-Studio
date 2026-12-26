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
 for(const [id,name,job] of [[2651,'Морозный жезл',22],[1861,'Графенс',0],[251,'Клинок-сосулька',0]]){
  const context=await browser.newContext({viewport:{width:1366,height:900}});
  await context.addInitScript(({id,name,job})=>{
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({
    race:1,gender:0,job,level:45,equipment:{0:{id,name}},
    refinements:{['0:'+id]:7},gems:{['0:'+id]:{type:'physical',element:'ice'}}
   }));
  },{id,name,job});
  await context.route('**/*',route=>
   route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   const slot=page.locator('.equipment-slot[data-slot-index="0"].equipped');
   await slot.waitFor({state:'visible',timeout:25000});await slot.click();
   const panel=page.locator('#stagePicker');
   const assertEffects=async(grade,en=false)=>{
    await page.waitForFunction(({id,grade,en})=>{
     const dl=document.querySelector('#stagePicker .stage-rich-fields');
     if(!dl)return false;
     const heads=[...dl.querySelectorAll('dt')],values=[...dl.querySelectorAll('dd')];
     const get=(ru,eng)=>values[heads.findIndex(n=>n.textContent.trim()===(en?eng:ru))]?.textContent.trim();
     const steps=grade?grade-6:0;
     const proc=get('Особый эффект','Special effect'),cost=get('Расход ОМ','MP cost');
     const accuracy=get('Точность','Accuracy'),int=get('ИНТ','INT');
     if(!grade)return !proc&&!cost&&!accuracy&&!int;
     if(id===2651)return !proc&&int==='+'+steps&&cost==='-'+2*steps+'%'&&
      get('Сопротивляемость магии льда','Ice magic resistance')==='+'+4*steps;
     if(accuracy!=='+'+7*steps||!proc?.includes(en?'Ice Blast':'Ледяной взрыв')||
      !proc.endsWith(' · '+5*steps+'%'))return false;
     if(id===1861)return cost==='-'+2*steps+'%'&&proc.includes(en?'magic hit':'заклинанием')&&
      get('Заморозка при взрыве','Freeze per blast')===8*steps+'%';
     return get('Шанс заморозки','Chance to inflict Freeze')==='+'+2*steps+'%';
    },{id,grade,en},{timeout:15000});
   };
   await assertEffects(7);
   await panel.locator('[data-grade="6"]').click();await assertEffects(null);
   await panel.locator('[data-grade="10"]').click();await assertEffects(10);
   await panel.locator('[data-enchant-key="element"][data-enchant-value="fire"]').click();
   await assertEffects(null);
   await panel.locator('[data-enchant-key="element"][data-enchant-value="ice"]').click();
   await assertEffects(10);
   await page.locator('#locale [data-locale="en"]').click();
   await page.waitForFunction(()=>document.documentElement.lang==='en');
   await assertEffects(10,true);
   await panel.locator('.stage-picker-head > button').click();
   const book=page.locator('#stageAttributes');
   if(!await book.isVisible())await page.locator('#hero').click();
   await book.locator('[data-book-page="attack"]').click();
   const active=book.locator('.stage-active-elemental');
   await active.waitFor({state:'visible'});
   const text=await active.innerText();
   assert.match(text,/Ice \+10/);
   assert.doesNotMatch(text,/Chance to freeze on hit|Phoenix Flame|\+-/);
   if(id===2651){
    assert.doesNotMatch(text,/Ice Blast/);
    assert.match(text,/INT: \+4/);assert.match(text,/MP cost: -8%/);
    assert.match(text,/Ice magic resistance: \+16/);
   }else{
    assert.match(text,/Ice Blast · estimated damage/);
    assert.equal(await active.locator('[data-weapon-proc-number="chance"]').innerText(),'20%');
    assert.equal(await active.locator('[data-weapon-proc-number="cooldown"]').innerText(),'2 s');
    assert.equal(await active.locator('[data-weapon-condition="blast-freeze"]').count(),id===1861?1:0);
    if(id===1861){
     assert.match(text,/Triggers on a magic hit/);assert.match(text,/Freeze chance per blast: 32%/);
     assert.doesNotMatch(text,/Chance to inflict Freeze/);
    }else assert.match(text,/Chance to inflict Freeze: \+8%/);
   }
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('Chromium conditional ice UX: wand, dagger, sword, +6/+7/+10, element, RU/EN, Hero Book');
}

async function runLightShield(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev',values={},writes=[];
 await context.addInitScript(()=>{
  if(localStorage.getItem('ps-build-studio.v1'))return;
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:1,gender:0,job:16,level:45,
   equipment:{1:{id:17033,name:'Щит света'}},
   refinements:{'1:17033':7},gems:{'1:17033':{type:'physical',element:'light'}}
  }));
 });
 await context.route('**/*',route=>{
  const request=route.request(),url=request.url();
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'Authorization,Content-Type',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const reply=payload=>route.fulfill({status:200,headers,
   contentType:'application/json',body:JSON.stringify(payload)});
  const path=new URL(url).pathname;
  if(path==='/api/overrides')return reply({values});
  if(path==='/api/admin/login')return reply({token:'a'.repeat(43),expires:Date.now()+600000});
  if(path==='/api/admin/catalog/test-write')return reply({
   ok:true,readback:true,cleaned:true,overrideReadback:true,
   overrideCleaned:true,activeCatalogUnchanged:true});
  if(path==='/api/admin/override'){
   const data=request.postDataJSON();
   assert.equal(request.headers().authorization,'Bearer '+'a'.repeat(43));
   assert.equal(data.expectedValue,Object.hasOwn(values,data.key)?values[data.key]:null);
   writes.push(data);values[data.key]=data.value;
   return reply({ok:true,key:data.key,value:data.value,conditional:true});
  }
  return route.abort();
 });
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  const slot=page.locator('.equipment-slot[data-slot-index="1"].equipped');
  await slot.waitFor({state:'visible',timeout:25000});
  const panel=page.locator('#stagePicker'),book=page.locator('#stageAttributes');
  const properties=panel.locator('.stage-rich-desc');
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
  await slot.click();
  await properties.waitFor({state:'visible'});
  assert.match(await properties.innerText(),/самоцвета света 7 или выше/);
  await showSummary(110);
  await change('[data-grade="6"]',100);
  await change('[data-grade="7"]',110);
  await change('[data-grade="8"]',110);
  await change('[data-enchant-key="element"][data-enchant-value="dark"]',100);
  await change('[data-enchant-key="element"][data-enchant-value="light"]',110);
  await change('[data-grade="10"]',110);
  await page.locator('#locale [data-locale="en"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  await showSummary(110);
  await slot.click();
  await properties.waitFor({state:'visible'});
  assert.match(await properties.innerText(),/Light Gem is 7 or higher/);
  await showSummary(110);
  await change('[data-grade="6"]',100);
  await change('[data-grade="7"]',110);
  await page.reload({waitUntil:'domcontentloaded'});
  await slot.waitFor({state:'visible',timeout:25000});
  await showSummary(110);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.equal(saved.refinements['1:17033'],7,'Reload keeps the actual +7 selection');
  assert.equal(saved.gems['1:17033'].element,'light','Reload keeps Light selected');

  await page.goto(base+'/#wiki/item/17033',{waitUntil:'domcontentloaded'});
  const wiki=page.locator('.wiki-page .wiki-description').first();
  await wiki.waitFor({state:'visible',timeout:25000});
  assert.match(await wiki.innerText(),/Light Gem is 7 or higher/);
  const rawEnglish=await wiki.evaluate(node=>node._sourceDescription);
  assert.match(rawEnglish,/Light Gem is greater than 7/,'Raw English source is immutable');
  await page.locator('#dockClose').click();
  await page.locator('#locale [data-locale="ru"]').click();
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="item"]').click();
  await page.locator('.wiki-equipment-type').selectOption('shield');
  await page.locator('[data-wiki-record="17033"]').click();
  await wiki.waitFor({state:'visible'});
  assert.match(await wiki.innerText(),/самоцвета света 7 или выше/);
  const rawRussian=await wiki.evaluate(node=>node._sourceDescription);
  assert.match(rawRussian,/самоцвета света больше, чем 7/);
  await page.keyboard.press('Control+Alt+Shift+P');
  await page.getByRole('dialog',{name:'Служебный вход'}).waitFor({state:'visible'});
  await page.locator('input[placeholder="Пароль администратора"]').fill('Shield owner fixture');
  await page.locator('.modal').getByRole('button',{name:'Войти',exact:true}).click();
  await page.locator('#ownerDock').waitFor({state:'visible'});
  const unchangedBlur=async node=>{
   const before=await node.innerText();
   await node.dblclick();
   const input=node.locator('[data-owner-text-field]');
   await input.waitFor({state:'visible'});
   assert.equal(await input.evaluate(node=>node.value),before,'Owner editor keeps the visible corrected wording');
   await input.press('Tab');
   await input.waitFor({state:'hidden'});
   assert.equal(await node.innerText(),before);
   assert.equal(writes.length,0,'Opening and blurring unchanged description must not write');
  };
  await unchangedBlur(wiki);
  await page.locator('#dockClose').click();
  await slot.click();
  await properties.waitFor({state:'visible'});
  await unchangedBlur(properties);
  await panel.locator('.stage-picker-head > button').click();
  await page.locator('#locale [data-locale="en"]').click();
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="item"]').click();
  await page.locator('.wiki-equipment-type').selectOption('shield');
  await page.locator('[data-wiki-record="17033"]').click();
  await wiki.waitFor({state:'visible'});
  await unchangedBlur(wiki);
  await page.locator('#dockClose').click();
  await slot.click();
  await properties.waitFor({state:'visible'});
  await unchangedBlur(properties);
  const authored=rawEnglish.replace(/<br\s*\/?>/gi,' ')+' Owner note.';
  await properties.dblclick();
  const editor=properties.locator('[data-owner-text-field]');
  await editor.fill(authored);
  await editor.press('Tab');
  try{
   await page.waitForFunction(expected=>document.querySelector('#stagePicker .stage-rich-desc')
    ?._sourceDescription===expected,authored,{timeout:20000});
  }catch(error){
   console.log('Shield owner refresh diagnostics',JSON.stringify({writes,
    current:await page.evaluate(()=>({
     text:document.querySelector('#stagePicker .stage-rich-desc')?.textContent,
     raw:document.querySelector('#stagePicker .stage-rich-desc')?._sourceDescription,
     errors:[...document.querySelectorAll('.ui-content-inline-error')].map(n=>n.textContent),
     view:document.querySelector('#stagePicker')?.dataset.view,
     language:document.documentElement.lang
    }))}));
   throw error;
  }
  assert.equal(writes.length,1);
  assert.equal(writes[0].key,'itemedit.17033');
  assert.deepEqual(JSON.parse(values['itemedit.17033']),{descEn:authored},
   'An explicit English Properties edit targets descEn only');
  await panel.locator('.stage-picker-head > button').click();
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="item"]').click();
  await page.locator('.wiki-equipment-type').selectOption('shield');
  await page.locator('[data-wiki-record="17033"]').click();
  await wiki.waitFor({state:'visible'});
  assert.equal(await wiki.evaluate(node=>node._sourceDescription),authored);
  assert.match(await wiki.innerText(),/Light Gem is greater than 7/,
   'Explicit owner prose takes priority over display correction');
  assert.match(await wiki.innerText(),/Owner note\.$/);
  await page.locator('#dockClose').click();
  await page.locator('#locale [data-locale="ru"]').click();
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="item"]').click();
  await page.locator('.wiki-equipment-type').selectOption('shield');
  await page.locator('[data-wiki-record="17033"]').click();
  await wiki.waitFor({state:'visible'});
  assert.match(await wiki.innerText(),/самоцвета света 7 или выше/);
  assert.equal(await wiki.evaluate(node=>node._sourceDescription),rawRussian,
   'English editing leaves the Russian source unchanged');
  assert.deepEqual(errors,[]);
  console.log('Chromium Light Shield: +6/+7/+8/+10, RU/EN Properties/Wiki, reload, zero-write blur, descEn-only edit');
 }finally{await context.close()}
}

export async function runConditionalFire867Smoke(browser,base){
 await runFire(browser,base);
 await runFrost(browser,base);
 await runLightShield(browser,base);
}
