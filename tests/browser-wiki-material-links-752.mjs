import assert from 'node:assert/strict';

// Real, read-only Wiki navigation: recipe ingredients, products and consumed
// items must link to exact source item IDs in both languages.
export async function runWikiMaterialLinks752Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1180,height:900}});
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const skill=async id=>{
  await page.goto(base+'/#wiki/skill/'+id,{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.locator('.wiki-page .wiki-skill-source-insight:not(.wiki-prereq-parameters):not(.wiki-successor-parameters)').waitFor({
   state:'visible',timeout:30000});
 };
 try{
  await page.goto(base+'/#wiki/skill/100000501',{waitUntil:'domcontentloaded'});
  await page.locator('.wiki-skill-metrics').waitFor({state:'visible',timeout:30000});
  const metrics=page.locator('.wiki-skill-metric');
  assert.deepEqual(await metrics.locator('dd').allInnerTexts(),['10','0','15','2500']);
  assert.equal(await page.locator('.wiki-skill-learning .wiki-class-tag').count(),7,
   'Confirmed classes stay beside the learning requirements');
  assert.match(await page.locator('.wiki-skill-learning').innerText(),/Уровень героя[\s\S]*5/);
  assert.match(await page.locator('.wiki-skill-learning').innerText(),/Требования веток не указаны/,
   'Missing catalog requirements are not described as unrestricted learning');
  const horizontal=await metrics.evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().top));
  assert.ok(horizontal.every(top=>Math.abs(top-horizontal[0])<2),'Desktop metrics share one compact row');
  await page.setViewportSize({width:390,height:844});
  const vertical=await metrics.evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().top));
  assert.ok(vertical.every((top,index)=>index===0||top>vertical[index-1]+15),
   'Phone metrics form a readable vertical list');
  await page.setViewportSize({width:1180,height:900});
  await skill(220002001);
  const recipe=page.locator('.wiki-page .wiki-skill-source-recipe').first();
  const ids=['50022','65011','50056'];
  assert.deepEqual(await recipe.locator('a.wiki-link').evaluateAll(anchors=>
   anchors.map(a=>a.getAttribute('href'))),
  ids.map(id=>'#wiki/item/'+id),'Crafting inputs and result have their own item links');
  assert.match(await recipe.innerText(),/Рецепт: 1 ×.*\+ 1 ×.*→ 1 ×/);
  const uses=page.locator('.wiki-page .wiki-skill-recipe-followups');
  assert.match(await uses.innerText(),/Используют результат:/);
  assert.deepEqual(await uses.locator('a.wiki-link').evaluateAll(a=>
   a.map(x=>x.getAttribute('href'))),[
   '#wiki/skill/220001001','#wiki/skill/220001003',
   '#wiki/skill/220006001'
  ]);
  const links=recipe.locator('a.wiki-link');
  assert.ok((await links.first().boundingBox())?.width>15,
   'Material references remain visible and compact');
  await links.first().click();
  await page.waitForFunction(()=>location.hash.includes('#wiki/item/50022'));
  assert.match(await page.locator('.wiki-page h3').first().innerText(),/Ядовитый корень/);
  await page.goBack();
  await recipe.waitFor({state:'visible',timeout:20000});

  await skill(320010001);
  assert.deepEqual(await page.locator('.wiki-page .wiki-skill-recipe-followups a.wiki-link')
   .evaluateAll(a=>a.map(x=>x.getAttribute('href'))),
   ['#wiki/skill/310003001'],'Holy Water links to Resurrection');
  await skill(220004001);
  assert.deepEqual(await page.locator('.wiki-page .wiki-skill-source-recipe a.wiki-link')
   .evaluateAll(anchors=>anchors.map(a=>a.getAttribute('href'))),
  ['#wiki/item/50025','#wiki/item/50024',
   '#wiki/item/65011','#wiki/item/50061']);
  await skill(310003001);
  const holy=page.locator('.wiki-page .wiki-skill-source-material');
  assert.match(await holy.innerText(),/Для применения нужно: 3 × Святая вода/);
  assert.equal(await holy.locator('a.wiki-link').first().getAttribute('href'),
   '#wiki/item/50059');
  await holy.locator('a.wiki-link').click();
  await page.waitForFunction(()=>location.hash.includes('#wiki/item/50059'));
  await page.goBack();
  await holy.waitFor({state:'visible',timeout:20000});

  // Both real OS Toxify skill variants consume the same exact Venom item.
  await skill(220001001);
  const poison=page.locator('.wiki-page .wiki-skill-source-material');
  assert.match(await poison.innerText(),/Для применения нужно: 1 × Ядовитое зелье/);
  assert.equal(await poison.locator('a.wiki-link').getAttribute('href'),
   '#wiki/item/50056');
  assert.match(await page.locator('.wiki-page .wiki-skill-source-insight:not(.wiki-prereq-parameters):not(.wiki-successor-parameters)').innerText(),
   /Эффект яда прекращается при смене оружия/);
  const plainInsight=await page.locator('.wiki-page .wiki-skill-source-insight:not(.wiki-prereq-parameters):not(.wiki-successor-parameters)').innerText();
  assert.match(plainInsight,/Действие умения/);
  assert.doesNotMatch(plainInsight,/Это сведения из игровых файлов|не рассчитанный урон/);
  await poison.locator('a.wiki-link').click();
  await page.waitForFunction(()=>location.hash.includes('#wiki/item/50056'));
  await page.goBack();
  await poison.waitFor({state:'visible',timeout:20000});

  // A linked trap is an encyclopedic action, never a Book material forecast.
  await skill(240005001);
  const crawling=page.locator('.wiki-page .wiki-skill-source-chain').first();
  assert.deepEqual(await crawling.locator('a.wiki-link')
   .evaluateAll(a=>a.map(x=>x.getAttribute('href'))),[
    '#wiki/skill/240005001','#wiki/skill/240005002','#wiki/skill/240005003'
   ]);
  assert.match(await crawling.innerText(),/Снаряд:/);
  assert.match(await crawling.innerText(),/Огненный взрыв:/);
  const trapCost=page.locator('.wiki-page .wiki-skill-source-material');
  assert.match(await trapCost.innerText(),/Расход: 2 ×/);
  assert.equal(await trapCost.locator('a.wiki-link').getAttribute('href'),'#wiki/item/65007');
  await crawling.locator('a[href="#wiki/skill/240005003"]').click();
  await page.waitForFunction(()=>location.hash.includes('#wiki/skill/240005003'));
  await page.goBack();
  await crawling.waitFor({state:'visible',timeout:20000});

  await skill(240002001);
  const explosive=page.locator('.wiki-page .wiki-skill-source-chain').first();
  assert.match(await explosive.innerText(),/Область:/);
  assert.equal(await explosive.locator('a.wiki-link').count(),2);

  // Two previously unmodeled composite actions and the new Storm chain.
  for(const [rootId,expected] of [
   [213608001,[213608001,213608002]],
   [330061001,[330061001,330061002]],
   [410026001,[410026001,410026002,410026004]]
  ]){
   await skill(rootId);
   const chain=page.locator('.wiki-page .wiki-skill-source-chain').first();
   assert.deepEqual(await chain.locator('a.wiki-link').evaluateAll(anchors=>
    anchors.map(a=>a.getAttribute('href'))),
    expected.map(id=>'#wiki/skill/'+id));
   assert.match(await chain.innerText(),/Попадание:/);
   assert.equal(await page.locator('.wiki-page .wiki-skill-source-insight:not(.wiki-prereq-parameters):not(.wiki-successor-parameters)').count(),1);
  }
  await skill(410026001);
  assert.deepEqual(await page.locator('.wiki-page .wiki-skill-source-chain').nth(1)
   .locator('a.wiki-link').evaluateAll(anchors=>anchors.map(a=>a.getAttribute('href'))),
   ['#wiki/skill/410026001','#wiki/skill/410026002','#wiki/skill/410026003']);
  await skill(340003001);
  const peace=page.locator('.wiki-page .wiki-skill-source-chain').first();
  assert.deepEqual(await peace.locator('a.wiki-link').evaluateAll(anchors=>
   anchors.map(a=>a.getAttribute('href'))),
   ['#wiki/skill/340003001','#wiki/skill/340003002',
    '#wiki/skill/340003003']);
  const peaceRoles=await peace.innerText();
  assert.match(peaceRoles,/Область:/);
  assert.match(peaceRoles,/Эффект:/);

  // Follow the exact prerequisite chain without changing the build.
  await page.goto(base+'/#wiki/skill/110101001',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  const nextSkill=page.locator('.wiki-page .wiki-prerequisite a[href="#wiki/skill/110101002"]');
  await nextSkill.waitFor({state:'visible',timeout:20000});
  assert.match(await nextSkill.innerText(),/Порез/);
  await nextSkill.click();
  await page.waitForFunction(()=>location.hash.includes('#wiki/skill/110101002'));
  assert.equal(await page.locator('.wiki-page .wiki-prerequisite a[href="#wiki/skill/110101001"]').count(),1);

  // Ordinary recipes remain visible; special internal actions stay discoverable.
  await page.goto(base+'/#wiki/item/50056',{waitUntil:'domcontentloaded'});
  await page.locator('.wiki-page .wiki-effect-usage-row').first().waitFor({state:'visible',timeout:20000});
  assert.ok(await page.locator('.wiki-page .wiki-effect-usage-row a[href="#wiki/skill/220002001"]').count());
  await page.goto(base+'/#wiki/item/70003',{waitUntil:'domcontentloaded'});
  const special=page.locator('.wiki-page details.wiki-special-skill-uses');
  await special.waitFor({state:'visible',timeout:20000});
  assert.equal(await special.getAttribute('open'),null);
  assert.match(await special.locator('summary').innerText(),/Дополнительные действия/);

  // Keep current Resurrection selection for the existing English checks.
  await skill(310003001);
  const close=page.locator('#dockClose');
  if(await close.isVisible())await close.click();
  await page.locator('#locale [data-locale="en"]').click();
  // A fresh Encyclopedia opening shows its home: choose the chapter and
  // source record explicitly before asserting the translated article.
  await page.locator('#nav [data-tab="wiki"]').click();
  await page.locator('[data-wiki-chapter="skill"]').click();
  const findSkill=page.locator('.wiki-controls input[type="search"]');
  await findSkill.click();await findSkill.fill('Revive');
  await page.locator('[data-wiki-record="310003001"]').click();
  await page.locator('.wiki-page .wiki-skill-source-material').waitFor({
   state:'visible',timeout:20000});
  const en=await page.locator('.wiki-page .wiki-skill-source-material').innerText();
  assert.match(en,/Requires: 3 ×/);
  assert.equal(await page.locator('.wiki-page .wiki-skill-source-material a.wiki-link')
   .getAttribute('href'),'#wiki/item/50059');
  await skill(220002001);
  const followupsEn=page.locator('.wiki-page .wiki-skill-recipe-followups');
  assert.match(await followupsEn.innerText(),/Uses the result:/);
  assert.match(await followupsEn.innerText(),/Toxify/);
  await skill(240005001);
  const trapEn=page.locator('.wiki-page .wiki-skill-source-chain').first();
  assert.match(await trapEn.innerText(),/Projectile:/);
  assert.match(await trapEn.innerText(),/Fire blast:/);
  await skill(220001003);
  const poisonEn=page.locator('.wiki-page .wiki-skill-source-material');
  assert.match(await poisonEn.innerText(),/Requires: 1 × Venom/);
  assert.equal(await poisonEn.locator('a.wiki-link').getAttribute('href'),
   '#wiki/item/50056');
  for(const [rootId,expected] of [
   [213608001,[213608001,213608002]],
   [330061001,[330061001,330061002]],
   [410026001,[410026001,410026002,410026004]]
  ]){
   await skill(rootId);
   const links=page.locator('.wiki-page .wiki-skill-source-chain').first();
   assert.deepEqual(await links.locator('a.wiki-link').evaluateAll(a=>
    a.map(x=>x.getAttribute('href'))),
    expected.map(id=>'#wiki/skill/'+id));
   assert.match(await links.innerText(),/Hit:/);
  }
  for(const [rootId,areaId,finalId] of [
   [340001001,340001002,340001003],
   [340001004,340001005,340001006],
   [340003001,340003002,340003003],
   [340004001,340004002,340004003]
  ]){
   await skill(rootId);
   const path=page.locator('.wiki-page .wiki-skill-source-chain').first();
   assert.deepEqual(await path.locator('a.wiki-link').evaluateAll(anchors=>
    anchors.map(a=>a.getAttribute('href'))),
    [rootId,areaId,finalId].map(id=>'#wiki/skill/'+id));
   const roles=await path.innerText();
   assert.match(roles,/Area:/);
   assert.match(roles,/Effect:/);
  }
  // The real browser runtime must not leak Russian safety messages into EN.
  // These rejection messages protect item IDs; they are never owner D1 copy.
  const itemCopy=await page.evaluate(()=>{
   const presenter=window.PandoraItemPresentation;
   const lookup=id=>({'1':'A B','2':'B C'}[id]||null);
   const single=id=>id==='1'?'Ring':null;
   const check=work=>{try{work();return null}catch(error){return error.message}};
   return {
    fallback:presenter.displayName({name:'12345'},undefined,'en'),
    ruFallback:presenter.displayName({name:'12345'}),
    overlap:check(()=>presenter.restoreReferences('A B C',
     '<item 1> and <item 2>.',lookup,'en')),
    duplicate:check(()=>presenter.restoreReferences('Ring and Ring',
     '<item 1>',single,'en'))
   };
  });
  assert.equal(itemCopy.fallback,'Unnamed item');
  assert.equal(itemCopy.ruFallback,'Без названия');
  assert.match(itemCopy.overlap,/^Item references overlap\./);
  assert.match(itemCopy.duplicate,/^The name “Ring” appears more than once\./);
  assert.doesNotMatch(itemCopy.overlap+itemCopy.duplicate,/Ссылки|Название|встречается/);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
}
