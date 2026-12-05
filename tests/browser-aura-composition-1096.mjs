import assert from 'node:assert/strict';

// Current hero controls, real item/skill catalog, and the selected historical
// aura model. External network is blocked; this is not a game-server test.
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
  const vitals=await page.locator('#originHp,#originMp').allTextContents();
  await aura('light',38);
  await priest('legacySkill:320011001',false);
  await aura('light',12);
  await priest('legacySkill:330051001',false);
  await aura('light',null);
  await priest('legacySkill:320011001',true);
  await aura('light',null,'A flat/percent bonus without an aura source creates no element');
  await priest('legacySkill:330051001',true);
  await aura('light',38);
  assert.deepEqual(await page.locator('#originHp,#originMp').allTextContents(),vitals,
   'Aura-only source toggles cannot change hero HP/MP');

  await weapon('fire');
  await aura('fire',36);
  await aura('light',38);
  await weapon('light');
  await aura('light',56);
  await aura('fire',null);
  await closeBook();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.locator('#locale [data-locale="en"]').click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  await aura('light',56);
  await priest('priestEnabled',false);
  await aura('light',14);
  await priest('priestEnabled',true);
  await aura('light',56);
  assert.deepEqual(errors,[]);
  console.log('Chromium aura composition: real Priest Earring, Holy Weapon, Enhancement, mixed fire/light gems, disabled caster, reload and RU/EN');
 }finally{await context.close()}
}
