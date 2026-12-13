import assert from 'node:assert/strict';

// Browser contract backed by the bundled OS tables and the first-level
// ENKIDU Warrior screenshots supplied from the live game.
export async function runInnateSkillMasterySmoke(browser,base){
 const context=await browser.newContext({viewport:{width:1280,height:900}});
 await context.route('**/*',route=>
  route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  // Wait until the mandatory D1 modal actually releases native inert.
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#catalogStatus')?.textContent?.includes('навыков')&&document.querySelector('#catalogStatus')?.textContent?.includes('предметов'),null,{timeout:25000});

  const skillSearch=page.locator('#pathSkillSearch');
  assert.equal(await skillSearch.getAttribute('autocomplete'),'none');
  assert.equal(await skillSearch.getAttribute('data-ps-noncredential-search'),'true');
  assert.equal(await skillSearch.getAttribute('name'),'ps-hero-skill-filter');
  assert.equal(await skillSearch.evaluate(el=>el.readOnly),false,
   'Standard Chromium search is editable; idle readOnly applies only in Yandex Browser');

  await page.locator('[data-race-preview="4"]').click();
  assert.equal(await page.locator('#raceGrid').getAttribute('data-preview-race'),'4');
  assert.match(await page.locator('[data-race-preview="4"] img').getAttribute('alt'),/Энкиду/);
  await page.locator('#originRaceConfirm').click();
  await page.locator('[data-origin-tab="class"]').click();
  await page.locator('[data-class-root="WARRIOR"]').click(); // Warrior path
  await page.locator('[data-class-preview="WARRIOR"]').click(); // Preview Warrior
  await page.locator('#originClassApply').click(); // Warrior itself
  assert.match(await page.locator('#activeJob').innerText(),/Воин/);
  assert.equal(await page.locator('#originLevelNumber').inputValue(),'1');
  assert.equal(await page.locator('#pathAutoMastery').isChecked(),true,
   'A fresh build must auto-fill green mastery by default');
  assert.equal(await page.locator('.path-owner-pencil').count(),0,
   'Players must not see the admin-only help pencils');
  await page.locator('#pathAutoMastery').uncheck(); // Exercise the independent manual green mastery starting from zero.
  const budget=await page.locator('#budgetState').innerText();
  assert.match(budget,/0[\s\S]*Вложено/);
  await page.locator('[data-origin-tab="stats"]').click();
  const stats=await page.locator('#originStats .origin-stat-input').evaluateAll(rows=>
   rows.map(row=>Number(row.value)));
  assert.deepEqual(stats,[10,9,3,5,5,2]);
  const originInput=page.locator('#originStats .origin-stat-input').first();
  assert.equal(await originInput.getAttribute('autocomplete'),'none');
  assert.equal(await originInput.getAttribute('data-game-numeric'),'true');
  assert.equal(await originInput.evaluate(input=>input.readOnly),false,
   'Chromium input must remain editable for direct typing');
  assert.equal(await page.locator('#originHp').innerText(),'181');
  assert.equal(await page.locator('#originMp').innerText(),'42');

  // All five innate melee lines must match the screenshots, not only Slash.
  for(const [key,green,potential] of [
   ['slash',5,25],['thrust',2,25],['brush',5,25],
   ['blow',2,20],['defense',4,25]
  ]){
   const branch=page.locator('#skillBranches [data-path-branch="'+key+'"]');
   await branch.waitFor({state:'visible'});
   assert.equal((await branch.locator('.count').innerText()).replaceAll(' ',''),
    green+'/'+potential,'Wrong innate baseline '+key);
  }
  const slash=page.locator('#skillBranches [data-path-branch="slash"]');
  await slash.waitFor({state:'visible'});
  assert.equal((await slash.locator('.count').innerText()).replaceAll(' ',''),'5/25');
  if(await slash.getAttribute('aria-expanded')!=='true')await slash.click();
  const spent=page.locator('[data-branch-control="slash:potential-number"]');
  const green=page.locator('[data-branch-control="slash:mastery-number"]');
  for(const control of [spent,green]){
   assert.equal(await control.getAttribute('autocomplete'),'none');
   assert.equal(await control.getAttribute('data-game-numeric'),'true');
  }
  assert.equal(await spent.inputValue(),'0');
  assert.equal(await green.inputValue(),'0');
  assert.equal(await green.getAttribute('min'),'0');
  assert.equal(await green.getAttribute('max'),'5');
  assert.match(await page.locator('.path-innate-baseline').first().innerText(),/Начально \(оч\.\): 5/);
  // Persisted legacy auto=true is not an instruction to max every branch.
  await page.locator('#pathAutoMastery').check();
  assert.equal((await slash.locator('.count').innerText()).replaceAll(' ',''),'5/25');
  assert.equal(await page.locator('[data-branch-control="slash:potential-number"]').inputValue(),'0');
  assert.equal(await page.locator('[data-branch-control="slash:mastery-number"]').inputValue(),'5');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#catalogStatus')?.textContent?.includes('навыков'),null,{timeout:25000});
  assert.equal(await page.locator('#pathAutoMastery').isChecked(),true);
  assert.equal((await page.locator('[data-path-branch="slash"] .count').innerText()).replaceAll(' ',''),'5/25');
  await page.locator('#pathAutoMastery').uncheck();
  await page.locator('[data-branch-control="slash:mastery-number"]').fill('4');
  await page.locator('[data-branch-control="slash:mastery-number"]').press('Tab');
  assert.equal(await page.locator('[data-branch-control="slash:mastery-number"]').inputValue(),'4');
  await page.locator('#pathAutoMastery').check();
  assert.equal((await page.locator('[data-path-branch="slash"] .count').innerText()).replaceAll(' ',''),'5/25');
  assert.equal(await page.locator('[data-branch-control="slash:mastery-number"]').inputValue(),'5');
  await page.locator('#pathAutoMastery').uncheck();
  assert.equal(await page.locator('[data-branch-control="slash:mastery-number"]').inputValue(),'4');
  assert.equal(await spent.inputValue(),'0');
  assert.match(await page.locator('#budgetState').innerText(),/0[\s\S]*Вложено/);

  const tactics=page.locator('#skillBranches [data-path-group="tactics"]');
  await tactics.click();
  const archery=page.locator('#skillBranches [data-path-branch="archery"]');
  assert.equal((await archery.locator('.count').innerText()).replaceAll(' ',''),'1/5');
  assert.equal(await page.locator('#skillBranches [data-path-branch="alchemy"]')
   .evaluate(node=>node.classList.contains('disabled-branch')),true);

  // The live client's Special section contains grey unavailable Racial
  // mastery as well as Riding. Racial passives are chosen in Origin.
  for(const group of ['prayer','magic']){
   await page.locator('#skillBranches [data-path-group="'+group+'"]').click();
   assert.equal(await page.locator('#skillBranches .branch-row').count(),4,
    'All '+group+' branches must be present');
   assert.equal(await page.locator('#skillBranches .branch-row.disabled-branch').count(),4,
    'All '+group+' branches must be disabled for Warrior');
  }
  await page.locator('#skillBranches [data-path-group="special"]').click();
  const racial=page.locator('#skillBranches [data-path-branch="race"]');
  assert.equal(await racial.isDisabled(),true);
  assert.match(await racial.innerText(),/Расовые/);
  assert.equal(await page.locator('#skillBranches [data-path-branch="riding"]').isDisabled(),true);
  assert.equal(await page.locator('#skillBranches [data-path-branch="riding"]').evaluate(node=>node.classList.contains('disabled-branch')),true);
  await page.locator('#pathSkillsTab').click();
  await skillSearch.click();
  assert.equal(await skillSearch.evaluate(el=>el.readOnly),false);
  await skillSearch.fill('удар');
  assert.equal(await skillSearch.inputValue(),'удар');
  // Sourced skill 100101001 has no character-level restriction (charLevel=0).
  // It does have branch requirements: never fabricate "unknown level".
  const strike=page.locator('#pathSkillGallery [data-skill-id="100101001"]');
  await strike.waitFor({state:'visible'});
  await strike.click();
  const details=page.locator('#pathSkillDetails');
  await details.waitFor({state:'visible'});
  assert.equal(await details.locator('dt').filter({hasText:'Уровень персонажа'}).count(),0,
   'Sourced zero requirement must not be presented as an unknown level');
  assert.doesNotMatch(await details.innerText(),/Нет известного порога/);
  assert.equal(await details.locator('dt').filter({hasText:'Характеристика'}).count(),1);
  assert.match(await details.innerText(),/Характеристика\s+Сила/);
  assert.doesNotMatch(await details.innerText(),/Характеристика\s+STR/);
  await skillSearch.press('Tab');
  assert.equal(await skillSearch.evaluate(el=>el.readOnly),false,
   'Ordinary Chromium remains editable; Yandex idle readOnly is tested separately');
  // Explicit UI acceptance for the exact-field steppers. A quick click
  // advances one point, while holding repeats until the mastery/budget cap.
  await page.locator('#pathGrowthTab').click();
  const melee=page.locator('[data-path-group="melee"]');
  if(await melee.getAttribute('aria-expanded')!=='true')await melee.click();
  const cut=page.locator('[data-path-branch="slash"]');
  if(await cut.getAttribute('aria-expanded')!=='true')await cut.click();
  const manual=page.locator('[data-branch-control="slash:mastery-number"]');
  assert.equal(await manual.inputValue(),'4');
  await page.locator('.path-point-mastery .path-point-increment').click();
  assert.equal(await manual.inputValue(),'5','Mastery + increments by exactly one');
  await page.locator('.path-point-mastery .path-point-decrement').click();
  assert.equal(await manual.inputValue(),'4','Mastery − decrements by exactly one');
  const holdMinus=page.locator('.path-point-mastery .path-point-decrement');
  await holdMinus.hover();
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
  const repeated=Number(await manual.inputValue());
  assert.ok(repeated>=0&&repeated<=2,
   'Holding minus repeats by one, clamps at zero, got '+repeated);
  await page.locator('#level').evaluate(el=>{
   el.value='4';el.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.waitForFunction(()=>document.querySelector('#originLevelNumber')?.value==='4');
  const investPlus=page.locator('.path-point-group:not(.path-point-mastery) .path-point-increment');
  await investPlus.click();
  assert.equal(await page.locator('[data-branch-control="slash:potential-number"]').inputValue(),'1',
   'Spent-point + consumes one available point');
  await investPlus.hover();await page.mouse.down();
  await page.waitForTimeout(600);await page.mouse.up();
  const invested=Number(await page.locator('[data-branch-control="slash:potential-number"]').inputValue());
  assert.ok(invested>=2&&invested<=3,'Investment hold clamps to L4 budget of 3, got '+invested);
  assert.equal(Number(await page.locator('[data-branch-control="slash:potential-range"]').inputValue()),5+invested,
   'The slider displays starting five plus invested points');
  // Detaching a rich racial-passive button cannot leave its preview floating.
  await page.locator('[data-origin-tab="race"]').click();
  const passive=page.locator('#originPassives .origin-passive').first();
  await passive.waitFor({state:'visible',timeout:12000});
  await page.mouse.move(1,1);
  await passive.hover();
  const richSkill=page.locator('#path-skill-hover-tooltip');
  await richSkill.waitFor({state:'visible',timeout:3000});
  await passive.evaluate(node=>node.remove());
  await richSkill.waitFor({state:'detached',timeout:2000});
  assert.equal(await richSkill.count(),0,'Detached passive must not retain a rich preview');
  // Player reset uses the same inline confirmation style as saved-build actions:
  // Cancel must preserve spent points; Confirm must clear ONLY skill investments.
  await page.locator('#pathResetPoints').click();
  const resetPanel=page.locator('#pathResetConfirm');
  await resetPanel.waitFor({state:'visible'});
  assert.match(await resetPanel.innerText(),/Экипировка и другие настройки героя сохранятся/);
  assert.equal(await page.locator('[data-branch-control="slash:potential-number"]').inputValue(),String(invested));
  await resetPanel.getByRole('button',{name:'Отмена'}).click();
  assert.equal(await resetPanel.count(),0);
  assert.equal(await page.locator('[data-branch-control="slash:potential-number"]').inputValue(),String(invested));
  await page.locator('#pathResetPoints').click();
  await resetPanel.getByRole('button',{name:'Да, сбросить очки'}).click();
  assert.equal(await resetPanel.count(),0);
  assert.equal(await page.locator('[data-branch-control="slash:potential-number"]').inputValue(),'0');
  assert.equal(await page.locator('#pathResetPoints').isVisible(),true);
  assert.deepEqual(errors,[]);
  console.log('Chromium innate mastery passed: Warrior Enkidu L1 5/2/5/2/4 + archery1, no spent points, manual green training, non-login search');
 }finally{await context.close()}
}
