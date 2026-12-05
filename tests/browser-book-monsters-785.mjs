import assert from 'node:assert/strict';

// The retired target model must not be downloaded or executed. Independent
// current-hero buff parameters and source-only encyclopedia data stay usable.
export async function runHeroBookMonsterPicker785Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:900,height:700}});
 await context.addInitScript(()=>localStorage.setItem('ps-build-studio.v1',JSON.stringify({
  race:0,job:23,level:45,points:{element:45},masteryFormat:2,
  masteryAuto:false,mastery:{element:50},attributeBuffs:{priestEnabled:false}
 })));
 const targetRequests=[];
 await context.route('**/*',route=>{
  const url=route.request().url();
  if(url.includes('pandora-studio-target-damage.js'))targetRequests.push(url);
  return url.startsWith(base+'/')?route.continue():route.abort();
 });
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.locator('#hero').click();
  await page.locator('#stageAttributes [data-book-page="buffs"]').click();
  const concentration=page.locator('#stageAttributes [data-book-setting="nextMagicConcentration"]');
  const ownSkills=concentration.locator('xpath=ancestor::details[1]');
  if(await ownSkills.getAttribute('open')===null)await ownSkills.locator(':scope > summary').click();
  await concentration.check();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1'))
   .attributeBuffs.nextMagicConcentration),true);
  assert.match(await concentration.locator('xpath=ancestor::*[contains(@class,"stage-combat-buff")][1]').innerText(),/35%/);
  await page.locator('.stage-book-close').click();
  assert.equal(await page.evaluate(()=>window.PandoraHeroBookLoader.ready()),true);
  const preview=await page.evaluate(async()=>{
   const [skills,classes,english]=await Promise.all([
    'data/os/skills.json','data/os/classes.json','data/os/strings.en.json'
   ].map(async path=>{
    const response=await fetch(path);
    if(!response.ok)throw Error('Missing current game data '+path);
    return response.json();
   }));
   const next=window.PandoraOSCalculator.nextMagicConcentrationPreview({
    skillCatalog:skills,classes,jobKey:'WARLOCK',level:45,
    masteries:{element:50,darkness:25},branchCaps:classes.WARLOCK.branchCaps
   });
   const host=document.createElement('div');
   host.id='monster-785-qa';host.style.width='350px';
   host.style.height='640px';host.style.overflow='auto';
   document.body.append(host);
   const render=(lang,page='effects')=>{
    document.documentElement.lang=lang;
    window.PandoraStageAttributes.render(host,{page,
     modifiers:{mp:220,stats:{dex:70,int:20},combat:{},
      healingSpells:{rows:[]},periodicRecovery:{rows:[]}},
     gameTerms:{skills,englishSkills:english.skills,
      branchLabels:{trap:'Ловушки'},englishBranches:{trap:'Trapping'},
      classes,englishClasses:english.classes},
     heroJobKey:'DISTURBANCE',heroLevel:45,
     heroMasteries:{trap:41},heroBranchCaps:classes.DISTURBANCE.branchCaps,
     // Presentation leftovers from an old caller are inert. These are
     // explicit fake sentinels, never results of a target simulation.
     targetMonsterChoices:[{id:22104,name:'Retired target sentinel'}],
     targetMonsterId:22104,
     targetSkillDamages:[{skillId:240005001,min:101,average:202,max:303}]
    });
   };
   window.__retiredMonsterBookRender=render;
   render('ru');
   return next;
  });
  assert.deepEqual(preview,{skillId:410000101,damageRate:35,penetration:30,mastery:50},
   'A source-checked hero buff must not depend on target simulation');
  const book=page.locator('#monster-785-qa');
  for(const lang of ['ru','en'])for(const chapter of ['summary','attack','defense','buffs','effects']){
   await page.evaluate(({lang,chapter})=>window.__retiredMonsterBookRender(lang,chapter),{lang,chapter});
   assert.equal(await book.locator('.stage-book-page').count(),1);
   for(const selector of ['.stage-book-damage-target','.stage-book-target-search',
    '.stage-target-damage-row','[data-book-setting="damageTarget"]'])
    assert.equal(await book.locator(selector).count(),0,
     'Retired monster-target UI must never reappear: '+selector);
   assert.doesNotMatch(await book.innerText(),/Retired target sentinel|Средний удар по цели|Average hit against/);
  }
  assert.equal(await page.evaluate(()=>typeof window.PandoraOSTargetDamage),'undefined');
  assert.deepEqual(targetRequests,[],'No retired target script is requested');
  assert.deepEqual(errors,[]);
  console.log('Chromium target retirement: no target script/API/UI, source-checked hero buff retained, all numeric chapters RU/EN');
 }finally{await context.close()}
}
