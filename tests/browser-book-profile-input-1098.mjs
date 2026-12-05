import assert from 'node:assert/strict';

// Real numeric editing must show the profile actually used by the calculator.
// All external traffic is blocked; this exercises only a local fixture hero.
export async function runBookProfileInput1098Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.addInitScript(()=>{
  if(localStorage.getItem('book-profile-1098-seeded'))return;
  localStorage.setItem('book-profile-1098-seeded','1');
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:0,gender:0,job:3,level:45,stats:{'Сила':2},name:'Book numeric profiles',
   equipment:{0:{id:1483}},attributeBuffs:{
    priestEnabled:true,priestClass:'ENCHANTER',priestSpi:134,
    priestBlessing:90,priestHymn:30,priestExorcism:26,
    allyPeaceSpi:134,allyPeaceHymn:30,allyNaturalLevel:45,
    remakedSkillIds:[330051001,340003001,330005001]
   }
  }));
 });
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
  route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const field=key=>page.locator('#stageBookPanel [data-book-setting="'+key+'"]');
 const stored=key=>page.evaluate(key=>JSON.parse(
  localStorage.getItem('ps-build-studio.v1')).attributeBuffs[key],key);
 const reveal=async key=>{
  const disclosure=field(key).locator('xpath=ancestor::details[1]');
  if(await disclosure.count()&&await disclosure.getAttribute('open')===null)
   await disclosure.locator(':scope > summary').click();
 };
 const focused=()=>page.evaluate(()=>document.activeElement?.dataset?.bookSetting||
  document.activeElement?.tagName);
 const effect=id=>field('legacySkill:'+id).locator(
  'xpath=ancestor::*[contains(@class,"stage-combat-buff")][1]');
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
  await page.locator('#hero').click();
  await page.locator('#stageAttributes [data-book-page="buffs"]').click();
  await reveal('priestSpi');
  assert.match(await effect(330051001).innerText(),/Святая аура оружия \+10/);
  const initial=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  await page.evaluate(()=>{
   const original=window.PandoraOSCalculator;
   window.__bookProfileCalls=[];
   window.PandoraOSCalculator={...original,base:(options)=>{
    window.__bookProfileCalls.push(structuredClone(options.attributeBuffs));
    const result=original.base(options);
    window.__bookProfileResult=result;
    return result;
   }};
  });

  // Invalid entries used to remain visible while both state and numbers kept
  // the previous profile. The native constraint flag alone was not shown.
  for(const raw of ['501','134.5','-1']){
   await field('priestSpi').fill(raw);
   await field('priestSpi').press('Tab');
   assert.equal(await field('priestSpi').inputValue(),'134',
    'Rejected Priest SPR must restore the value actually used by the hero');
   assert.equal(await stored('priestSpi'),134);
   assert.equal(await focused(),'priestBlessing');
   assert.match(await effect(330051001).innerText(),/Святая аура оружия \+10/);
  }
  assert.equal(await page.evaluate(()=>window.__bookProfileCalls.length),0,
   'Rejected text must not recalculate with an invalid caster profile');

  await page.evaluate(()=>{
   window.__bookProfileNodes={
    spi:document.querySelector('[data-book-setting="priestSpi"]'),
    blessing:document.querySelector('[data-book-setting="priestBlessing"]'),
    holy:document.querySelector('[data-book-setting="legacySkill:330051001"]'),
    tab:document.querySelector('#stageBookTab_buffs')
   };
  });
  await field('priestSpi').fill('200');
  await field('priestSpi').press('Tab');
  assert.equal(await stored('priestSpi'),200);
  assert.equal(await field('priestSpi').inputValue(),'200');
  assert.equal(await focused(),'priestBlessing','Valid Tab must reach the next field');
  assert.match(await effect(330051001).innerText(),/Святая аура оружия \+14/);
  assert.equal(await page.evaluate(()=>Object.entries(window.__bookProfileNodes)
   .every(([key,node])=>node===document.querySelector({
    spi:'[data-book-setting="priestSpi"]',blessing:'[data-book-setting="priestBlessing"]',
    holy:'[data-book-setting="legacySkill:330051001"]',tab:'#stageBookTab_buffs'
   }[key]))),true,'Numeric commit keeps the native focus/click destinations mounted');
  await field('priestBlessing').fill('80');
  await field('priestBlessing').press('Shift+Tab');
  assert.equal(await stored('priestBlessing'),80);
  assert.equal(await focused(),'priestSpi','Shift+Tab must return to the previous field');
  await field('priestSpi').fill('200.5');
  await field('priestSpi').press('Tab');
  assert.equal(await field('priestSpi').inputValue(),'200',
   'Invalid input after a successful edit restores the latest accepted value');
  assert.equal(await stored('priestSpi'),200);

  // Changing Blessing changes the recipient's attributes through Encouragement
  // and therefore a different ally's War Cry summary too. Patch every effect
  // summary, not just the description beside the edited caster field.
  await field('priestEncouragement').check();
  await reveal('combatWarCry');await field('combatWarCry').check();
  const cry=field('combatWarCry').locator(
   'xpath=ancestor::*[contains(@class,"stage-combat-buff")][1]');
  const cryValues=[],cryBases=[];
  for(const amount of ['61','90']){
   await reveal('priestBlessing');
   await field('priestBlessing').fill(amount);await field('priestBlessing').press('Tab');
   const value=await page.evaluate(()=>10+Math.floor(
    window.__bookProfileResult.combat.attack.walkingBase*20/100));
   cryValues.push(value);
   cryBases.push(await page.evaluate(()=>({base:window.__bookProfileResult.combat.attack.walkingBase,
    str:window.__bookProfileResult.stats.str})));
   assert.match(await cry.innerText(),new RegExp('\\+'+value+' атаки'));
  }
  assert.notEqual(cryValues[0],cryValues[1],
   'Fixture must change the separate recipient-derived ally summary: '+JSON.stringify(cryBases));

  await page.evaluate(()=>{
   window.__bookProfileMutations=[];
   window.__bookProfileObserver=new MutationObserver(records=>
    window.__bookProfileMutations.push(...records.map(record=>record.type)));
   window.__bookProfileObserver.observe(document.querySelector('#stageAttributes'),
    {subtree:true,childList:true,attributes:true,characterData:true});
  });
  await field('priestBlessing').fill('090');await field('priestBlessing').press('Tab');
  assert.equal(await field('priestBlessing').inputValue(),'90');
  assert.deepEqual(await page.evaluate(()=>{
   window.__bookProfileObserver.disconnect();return window.__bookProfileMutations;
  }),[],'An unchanged numeric profile must not rewrite mounted Book text or attributes');

  // One real pointer click must commit the edited number AND toggle its target.
  // Retrying a locator action would conceal a detached first click target.
  await field('priestSpi').fill('135');
  await field('legacySkill:330051001').scrollIntoViewIfNeeded();
  const box=await field('legacySkill:330051001').boundingBox();
  assert.ok(box);
  await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
  assert.equal(await stored('priestSpi'),135);
  assert.equal(await field('legacySkill:330051001').isChecked(),false,
   'A pointer click after numeric editing must not be swallowed by a rerender');
  assert.equal((await stored('remakedSkillIds')).includes(330051001),false);
  await field('legacySkill:330051001').check();

  await reveal('allyNaturalLevel');
  await field('allyNaturalLevel').fill('30');
  await field('allyNaturalLevel').press('Tab');
  assert.equal(await stored('allyNaturalLevel'),30);
  assert.match(await effect(330005001).innerText(),/ОМ \+3/);
  assert.equal(await focused(),'legacySkill:340003001');
  await field('allyNaturalLevel').fill('99');
  await field('allyNaturalLevel').press('Tab');
  assert.equal(await field('allyNaturalLevel').inputValue(),'55');
  assert.equal(await stored('allyNaturalLevel'),55);
  assert.match(await effect(330005001).innerText(),/ОМ \+5/);
  await field('allyPeaceSpi').fill('135');
  await field('allyPeaceSpi').press('Tab');
  assert.equal(await focused(),'allyPeaceHymn');
  assert.match(await effect(340003001).innerText(),/Порог защищённого удара: 100/);
  await field('allyPeaceHymn').fill('99');
  await field('allyPeaceHymn').press('Shift+Tab');
  assert.equal(await field('allyPeaceHymn').inputValue(),'45');
  assert.equal(await stored('allyPeaceHymn'),45);
  assert.equal(await focused(),'allyPeaceSpi');

  // All six controls share the same commit rule, on both language surfaces.
  const keys=['priestSpi','priestBlessing','priestHymn',
   'allyPeaceSpi','allyPeaceHymn','allyNaturalLevel'];
  for(const language of ['ru','en']){
   if(language==='en'){
    await page.locator('#locale [data-locale="en"]').click();
    await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
    await page.waitForFunction(()=>document.documentElement.lang==='en');
   }
   for(const key of keys){
    await reveal(key);
    const accepted=await stored(key);
    await field(key).fill('134.5');await field(key).press('Tab');
    assert.equal(await field(key).inputValue(),String(accepted),language+' '+key);
    assert.equal(await stored(key),accepted,language+' saved '+key);
   }
  }
  assert.match(await effect(330005001).innerText(),/MP \+5/);
  const final=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  for(const key of ['race','gender','job','level','name','stats','equipment','souls','gems'])
   assert.deepEqual(final[key],initial[key],key+' was unrelated to caster editing');
  const last=await page.evaluate(()=>window.__bookProfileCalls.at(-1));
  for(const key of keys)assert.equal(last[key],final.attributeBuffs[key],
   'Calculator and saved profile agree for '+key);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
  await page.locator('#stageAttributes [data-book-page="buffs"]').click();
  for(const key of keys)assert.equal(await field(key).inputValue(),String(final.attributeBuffs[key]));
  assert.deepEqual(errors,[]);
  console.log('Chromium Book profiles1098: six canonical numeric inputs, current effects, Tab/Shift+Tab, single pointer action, RU/EN and reload');
 }finally{await context.close()}
}
