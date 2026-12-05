import assert from 'node:assert/strict';

// Current hero controls, real item/skill catalog and pooled aura channels.
// External network is blocked; this is not a game-server test.
export async function runAuraComposition1096Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.addInitScript(()=>{
  if(localStorage.getItem('aura-1096-seeded'))return;
  localStorage.setItem('aura-1096-seeded','1');
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:0,gender:0,job:3,level:45,stats:{},name:'Holy aura composition',
   equipment:{0:{id:1483},12:{id:22051}},
   attributeBuffs:{priestEnabled:true,priestClass:'ENCHANTER',priestSpi:134,
    priestBlessing:90,priestHymn:30,priestExorcism:26,
    remakedSkillIds:[330051001,320011001]}
  }));
 });
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
  route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const chapter=async name=>{
  if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
  await page.locator('#stageAttributes [data-book-page="'+name+'"]').click();
 };
 const aura=async(element,expected,message)=>{
  await chapter('attack');
  const row=page.locator('#stageBookPanel [data-chapter-stat="aura:'+element+'"]');
  if(expected===null){assert.equal(await row.count(),0,message);return}
  await row.waitFor({state:'visible'});
  assert.equal(Number(await row.locator('strong').innerText()),expected);
 };
 const priest=async(key,on)=>{
  await chapter('buffs');
  const section=page.locator('#stageBookPanel [data-book-section="priest"]');
  if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
  await section.locator('[data-book-setting="'+key+'"]').setChecked(on);
 };
 const priestNumber=async(key,value)=>{
  await chapter('buffs');
  const section=page.locator('#stageBookPanel [data-book-section="priest"]');
  if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
  const input=section.locator('[data-book-setting="'+key+'"]');
  await input.fill(String(value));
  await input.press('Tab');
 };
 const heroStats=async()=>{
  await chapter('summary');
  const attack=await page.locator('#stageBookPanel [data-result-group="attack"] .stage-result-tile')
   .first().locator('strong').innerText();
  assert.match(attack,/\d/,'The real equipped hero must have a numeric physical ATK');
  assert.doesNotMatch(attack,/—/,'An unknown/null attack cannot prove numeric stability');
  return {attack,vitals:await page.locator('#originHp,#originMp').allTextContents()};
 };
 const closeBook=async()=>{
  if(await page.locator('#stageAttributes').isVisible())await page.locator('.stage-book-close').click();
 };
 const weapon=async element=>{
  await closeBook();
  await page.locator('.equipment-slot[data-slot-index="0"]').click();
  const panel=page.locator('#stagePicker');
  await panel.locator('[data-grade="5"]').click();
  await panel.locator('[data-enchant-key="type"][data-enchant-value="physical"]').click();
  await panel.locator('[data-enchant-key="element"][data-enchant-value="'+element+'"]').click();
  await panel.locator('.stage-picker-head > button').click();
 };
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
  const baseHero=await heroStats();
  await aura('light',37);
  await priest('legacySkill:320011001',false);
  await aura('light',12);
  await priest('legacySkill:330051001',false);
  await aura('light',null);
  await priest('legacySkill:320011001',true);
  await aura('light',null,'A flat/percent bonus without an aura source creates no element');
  await priest('legacySkill:330051001',true);
  await aura('light',37);
  assert.deepEqual(await heroStats(),baseHero,
   'Aura-only source toggles cannot change numeric physical ATK or hero HP/MP');

  await weapon('fire');
  await aura('fire',35);
  await aura('light',37);
  const refinedHero=await heroStats();
  await weapon('light');
  await aura('light',55);
  await aura('fire',null);
  assert.deepEqual(await heroStats(),refinedHero,
   'Changing the aura element at the same grade cannot change physical ATK or HP/MP');
  await priestNumber('priestBlessing',70);
  // Holy 10 + light gem 12; flat 18 + earring 2; 50% of 22 is exactly 11.
  await aura('light',53);
  assert.deepEqual(await heroStats(),refinedHero,
   'An integral external aura percentage cannot become a physical ATK bonus');
  await priestNumber('priestBlessing',90);
  await aura('light',55);
  await closeBook();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.locator('#locale [data-locale="en"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  await aura('light',55);
  assert.deepEqual(await heroStats(),refinedHero,'Reload and translation preserve numeric hero stats');
  await priest('priestEnabled',false);
  await aura('light',14);
  await priest('priestEnabled',true);
  await aura('light',55);
  assert.deepEqual(await heroStats(),refinedHero,'External buff enable/disable preserves physical ATK');
  assert.deepEqual(errors,[]);
  console.log('Chromium aura composition: current fractional/integral rounding, real Priest Earring and external buffs, stable numeric ATK/HP/MP, mixed gems, reload and RU/EN');
 }finally{await context.close()}
}
