import assert from 'node:assert/strict';

// Current physical-gem bases and magical-gem percentages in the real UI.
// No enemy input, combat simulation, real account or external request.
export async function runCurrentPhysicalGems1097Smoke(browser,base){
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.addInitScript(()=>{
  if(localStorage.getItem('current-gems-1097-seeded'))return;
  localStorage.setItem('current-gems-1097-seeded','1');
  localStorage.setItem('ps-build-studio.v1',JSON.stringify({
   race:0,gender:0,job:3,level:45,equipment:{0:{id:1483}},
   refinements:{'0:1483':5},gems:{'0:1483':{type:'physical',element:'fire'}},
   attributeBuffs:{priestEnabled:false}
  }));
 });
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
  route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const closeBook=async()=>{
  if(await page.locator('#stageAttributes').isVisible())
   await page.locator('.stage-book-close').click();
 };
 const choose=async(grade,element,type='physical')=>{
  await closeBook();
  await page.locator('.equipment-slot[data-slot-index="0"]').click();
  const picker=page.locator('#stagePicker');
  await picker.locator('[data-grade="'+grade+'"]').click();
  await picker.locator('[data-enchant-key="type"][data-enchant-value="'+type+'"]').click();
  await picker.locator('[data-enchant-key="element"][data-enchant-value="'+element+'"]').click();
  await picker.locator('.stage-picker-head > button').click();
  await page.locator('#hero').click();
  await page.locator('#stageAttributes [data-book-page="attack"]').click();
 };
 const checkAura=async(element,expected)=>{
  const rows=page.locator('#stageBookPanel [data-chapter-stat^="aura:"]');
  assert.equal(await rows.count(),expected===null?0:1);
  if(expected!==null)assert.equal(Number(await page.locator(
   '#stageBookPanel [data-chapter-stat="aura:'+element+'"] strong').innerText()),expected);
 };
 // Recorded from the same real equipment fixture before the 1101 change.
 // Item Forth changes STR/MP between grades, so compare each grade with
 // its own baseline, not one grade against the other.
 const magicCases={
  2:{percent:3,hero:{stats:{vit:7,str:9,agi:4,dex:6,spi:4,int:5},
   hp:2592,mp:272,attack:94,minimum:60,magicAttack:104}},
  10:{percent:32,hero:{stats:{vit:7,str:10,agi:4,dex:6,spi:4,int:5},
   hp:2592,mp:332,attack:95,minimum:60,magicAttack:133}}
 };
 const checkMagic=async grade=>{
  const expected=magicCases[grade];
  await checkAura('fire',null);
  assert.equal(await page.locator('#stageBookPanel [data-chapter-stat="magicGem:fire"] strong').innerText(),
   expected.percent+'%');
  await page.locator('#stageAttributes [data-book-page="summary"]').click();
  const attackTiles=page.locator('#stageBookPanel [data-result-group="attack"] .stage-result-tile');
  assert.equal(await attackTiles.first().locator('strong').innerText(),
   expected.hero.minimum+'–'+expected.hero.attack,
   'The magical-gem breakdown must not add another physical ATK bonus');
  assert.equal(await attackTiles.nth(3).locator('strong').innerText(),
   expected.hero.magicAttack+'%',
   'The magical-gem breakdown must not add its percentage or flat again to total MATK');
  await page.locator('#stageAttributes [data-book-page="attack"]').click();
 };
 const reloadInLocale=async locale=>{
  await closeBook();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.locator('#locale [data-locale="'+locale+'"]').click();
  await page.waitForFunction(value=>document.documentElement.lang===value,locale);
  await page.locator('#hero').click();
  await page.locator('#stageAttributes [data-book-page="attack"]').click();
 };
 const storedWeapon=async(type,grade)=>{
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  assert.deepEqual(stored.gems['0:1483'],{type,element:'fire'});
  assert.equal(stored.refinements['0:1483'],grade);
 };
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.evaluate(()=>{
   const original=window.PandoraOSCalculator;
   window.PandoraOSCalculator={...original,base:(...args)=>{
    const result=original.base(...args);
    if(result)window.__gemHero1097={stats:result.stats,hp:result.hp,mp:result.mp,
     attack:result.combat.attack.known,minimum:result.combat.attack.minimum,
     magicAttack:result.combat.magicAttack.known,
     auras:result.gemstones.auras,magic:result.gemstones.magic};
    return result;
   }};
  });
  // Independent answers replayed from the current primary source, at the
  // last unchanged grade, the first corrected grade and maximum grade.
  const expected={fire:[9,12,26],ice:[6,9,20],lightning:[14,18,41],
   poison:[6,9,20],light:[12,16,36],dark:[12,16,36]};
  for(const [index,grade] of [5,6,10].entries()){
   let baseline=null;
   for(const [element,values] of Object.entries(expected)){
    await choose(grade,element);
    await checkAura(element,values[index]);
    const result=await page.evaluate(()=>window.__gemHero1097);
    assert.deepEqual(result.auras,{[element]:values[index]});
    assert.deepEqual(result.magic,{});
    const hero={stats:result.stats,hp:result.hp,mp:result.mp,
     attack:result.attack,minimum:result.minimum};
    if(baseline)assert.deepEqual(hero,baseline,
     'An elemental aura must not become additional physical ATK or hero stats');
    else baseline=hero;
   }
  }
  await choose(0,'dark');
  await checkAura('dark',null);
  for(const grade of [2,10]){
   await choose(grade,'fire','magical');
   await checkMagic(grade);
   const {auras,magic,...hero}=await page.evaluate(()=>window.__gemHero1097);
   assert.deepEqual(auras,{},'Magical gems must not create physical elemental aura');
   assert.deepEqual(magic,{fire:magicCases[grade].percent});
   assert.deepEqual(hero,magicCases[grade].hero,
    'Updating only the magical-gem component must preserve the same-grade hero baseline');
  }
  await reloadInLocale('en');
  await checkMagic(10);
  await storedWeapon('magical',10);
  await choose(2,'fire','magical');
  await checkMagic(2);
  await reloadInLocale('ru');
  await checkMagic(2);
  await storedWeapon('magical',2);
  await choose(10,'fire');
  await checkAura('fire',26);
  await reloadInLocale('en');
  await checkAura('fire',26);
  await storedWeapon('physical',10);
  assert.equal(await page.evaluate(()=>typeof window.PandoraOSTargetDamage),'undefined');
  assert.deepEqual(errors,[]);
  console.log('Chromium current gems: physical 6 elements +5/+6/+10 and +0, magical +2/+10, unchanged same-grade MATK/ATK/stats, persisted RU/EN');
 }finally{await context.close()}
}
