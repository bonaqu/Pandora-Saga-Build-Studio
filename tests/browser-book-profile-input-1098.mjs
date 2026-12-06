import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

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
 await runRestoredAllyProfiles1105(browser,base);
 await runAllySourceApp1106(browser,base);
 await runPeaceSourceApp1108(browser,base);
 await runFreeWindSourceApp1109(browser,base);
 await runRestoredPriestProfile1102(browser,base);
 await runPriestRemoval1110(browser,base);
 await runPriestSourceApp1110(browser,base);
 await runFixedPartySourceApp1111(browser,base);
 await runPriestOwnerCaption1102(browser);
}

async function runFixedPartySourceApp1111(browser,base){
 const original=JSON.parse(readFileSync(new URL('../data/os/skills.json',import.meta.url),'utf8')),
  originalClasses=JSON.parse(readFileSync(new URL('../data/os/classes.json',import.meta.url),'utf8')),
  originalMeta=JSON.parse(readFileSync(new URL('../data/os/meta.json',import.meta.url),'utf8')),
  ids=[100055001,330004001,320002001];
 for(const mode of ['source-level','source-fv2','missing','caster-missing','caster-inherited-record']){
  const skills=structuredClone(original),classes=structuredClone(originalClasses),meta=structuredClone(originalMeta),
   unavailable=mode==='caster-missing'?ids.filter(id=>id!==320002001):ids;
  for(const id of ids){
   if(mode==='source-level')skills[id].charLevel++;
   if(mode==='source-fv2')skills[id].funcs[0].fv2[3]=1;
   if(mode==='missing')delete skills[id];
  }
  if(mode==='missing')meta.counts.skills=Object.keys(skills).length;
  if(mode==='caster-missing'){
   // Missing Mass/Divine casters pass the ordinary boot contract. The
   // priest roster remains intact: do not weaken that separate loader gate.
   for(const id of unavailable)for(const key of Object.keys(skills[id].classes))delete classes[key];
   if(Object.hasOwn(meta.counts,'classes'))meta.counts.classes=Object.keys(classes).length;
  }
  for(const language of ['ru','en']){
   const context=await browser.newContext({viewport:{width:1366,height:900}}),errors=[],alias=language==='en';
   await context.addInitScript(({mode,ids,alias,casters})=>{
    localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:4,gender:0,job:0,level:45,
     name:'Fixed party source regression',attributeBuffs:{honorTitle:null,priestEnabled:false,
      priestClass:'ENCHANTER',priestSpi:134,priestBlessing:500,priestHymn:66,
      allyNaturalLevel:56,allyPeaceSpi:'134',allyPeaceHymn:46,
      remakedSkillIds:ids.filter(id=>!alias||id!==330004001).sort((a,b)=>a-b),
      resistanceSkillIds:alias?[330004001,410003001]:[410003001]}}));
    const changed=new WeakSet(),mutate=classes=>{
     if(mode!=='caster-inherited-record'||!classes||changed.has(classes))return;
     changed.add(classes);
     const inherited=Object.fromEntries(casters.map(key=>[key,classes[key]]));
     for(const key of casters)delete classes[key];
     Object.setPrototypeOf(classes,inherited);
    };
    window.__fixedParty1111Calls=0;window.__fixedParty1111Writes=0;
    const setItem=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
     if(key==='ps-build-studio.v1')window.__fixedParty1111Writes++;
     return setItem.call(this,key,value);
    };
    let calculator;
    Object.defineProperty(window,'PandoraOSCalculator',{configurable:true,
     get:()=>calculator,set:value=>{
      calculator={...value,alliedBuffSource:options=>{
       mutate(options.classCatalog);return value.alliedBuffSource(options);
      },base:options=>{
       mutate(options.combatContext?.allyClasses);
       const result=value.base(options);window.__fixedParty1111Calls++;
       if(result)window.__fixedParty1111Result={stats:result.stats,hp:result.hp,mp:result.mp,
        accuracy:result.combat.accuracy.known,resistances:result.resistances,
        regeneration:result.regeneration};
       return result;
      }};
     }});
   },{mode,ids,alias,casters:[...new Set(ids.flatMap(id=>Object.keys(original[id].classes)))]});
   await context.route('**/*',route=>{
    const url=route.request().url();if(!url.startsWith(base+'/'))return route.abort();
    const pathname=new URL(url).pathname;
    if(pathname==='/data/os/skills.json')return route.fulfill({contentType:'application/json',body:JSON.stringify(skills)});
    if(pathname==='/data/os/classes.json')return route.fulfill({contentType:'application/json',body:JSON.stringify(classes)});
    if(pathname==='/data/os/meta.json')return route.fulfill({contentType:'application/json',body:JSON.stringify(meta)});
    return route.continue();
   });
   const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
   const field=id=>page.locator('#stageBookPanel [data-book-setting="legacySkill:'+id+'"]'),
    current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')).attributeBuffs),
    result=()=>page.evaluate(()=>window.__fixedParty1111Result);
   try{
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
    await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
    await page.locator('#locale [data-locale="'+language+'"]').click();
    await page.waitForFunction(language=>document.documentElement.lang===language,language);
    if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
    await page.locator('#stageAttributes [data-book-page="buffs"]').click();
    const section=field(ids[0]).locator('xpath=ancestor::details[1]');
    if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
    const expected=await current(),beforeResult=await result();
    assert.equal(expected.priestBlessing,500);assert.equal(expected.priestHymn,66);
    assert.equal(expected.allyPeaceSpi,'134');
    assert.equal(await page.locator('#stageBookPanel .stage-buff-overview>strong').textContent(),'4');
    for(const id of ids){
     assert.equal(await field(id).isChecked(),true,mode+' '+id+' retained selection');
     assert.equal(await field(id).isEnabled(),true,mode+' '+id+' removable');
     const summary=page.locator('#stageBookPanel [data-book-buff-summary="legacySkill:'+id+'"]'),
      reason=page.locator('#stageBookPanel [data-book-ally-unapplied="legacySkill:'+id+'"]');
     if(unavailable.includes(id)){
      assert.equal(await summary.isVisible(),false);assert.equal(await summary.textContent(),'');
      assert.equal(await reason.innerText(),language==='en'?'Not applied':'Не применяется');
     }else{
      assert.equal(await summary.isVisible(),true);assert.match(await summary.innerText(),/\+90/);
      assert.equal(await reason.isVisible(),false);
     }
    }
    for(const [index,id] of unavailable.entries()){
     await field(id).evaluate(node=>{window.__fixedParty1111Toggle=node});
     await field(id).scrollIntoViewIfNeeded();const box=await field(id).boundingBox();assert.ok(box);
     assert.equal(await field(id).evaluate(node=>{
      const rect=node.getBoundingClientRect();return document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)===node;
     }),true,'The checkbox receives the single physical click');
     await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
     expected.remakedSkillIds=expected.remakedSkillIds.filter(selected=>selected!==id);
     if(id===330004001)expected.resistanceSkillIds=expected.resistanceSkillIds.filter(selected=>selected!==id);
     assert.deepEqual(await current(),expected,'Removal changes only this source selection, keeping raw profiles and elemental choice');
     assert.equal(await page.locator('#stageBookPanel .stage-buff-overview>strong').textContent(),String(3-index));
     assert.deepEqual(await result(),beforeResult,'Removing an unavailable source leaves the actual recipient result unchanged');
     const rejected=await page.evaluate(()=>{
      const snapshot=()=>({state:localStorage.getItem('ps-build-studio.v1'),
       calls:window.__fixedParty1111Calls,writes:window.__fixedParty1111Writes}),before=snapshot(),
       input=window.__fixedParty1111Toggle;
      input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));
      return {before,after:snapshot()};
     });
     assert.deepEqual(rejected.after,rejected.before,'Actual setter rejects re-enable without writing or recalculating');
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 }
 console.log('Chromium fixed party1111 app: ten RU/EN bootstraps, source and caster drift, legacy Divine alias, one-click removal and rejected re-enable');
}

// Only localhost catalog responses change. Saved selection, the actual app
// setter and C.base all execute through the normal application lifecycle.
async function runAllySourceApp1106(browser,base){
 const original=JSON.parse(readFileSync(new URL('../data/os/skills.json',import.meta.url),'utf8'));
 const originalMeta=JSON.parse(readFileSync(new URL('../data/os/meta.json',import.meta.url),'utf8'));
 const runtimeKeys=['combatWarCry','combatWindAssist','combatWindBlessing'];
 const runtimeIds=[320001001,260006001,320004001];
 for(const mode of ['unavailable','missing','valid-source-invalid-profile',
  'runtime-current','runtime-requirements','runtime-level','runtime-missing']){
  const skills=structuredClone(original),meta=structuredClone(originalMeta);
  const runtime=mode.startsWith('runtime-');
  if(mode==='unavailable'){
   skills[330005001].classes={};skills[320006001].classes={WARRIOR:1};
  }else if(mode==='missing'){
   delete skills[330005001];delete skills[320006001];
   // Keep the synthetic snapshot internally complete. The unchanged startup
   // gate must still reject a short collection with an old declared count.
   meta.counts.skills=Object.keys(skills).length;
  }
  if(runtime)for(const id of runtimeIds){
   if(mode==='runtime-requirements')skills[id].reqs=[{branch:'blessing',amount:999}];
   if(mode==='runtime-level')skills[id].charLevel=29;
   if(mode==='runtime-missing')delete skills[id];
  }
  if(mode==='runtime-missing')meta.counts.skills=Object.keys(skills).length;
  const context=await browser.newContext({viewport:{width:1366,height:900}}),errors=[],writes=[];
  await context.addInitScript(({mode,runtime})=>{
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:4,gender:0,job:0,level:45,
    name:'Ally source fixture',attributeBuffs:{priestEnabled:false,allyNaturalLevel:56,
     remakedSkillIds:runtime||mode==='valid-source-invalid-profile'?[]:[330005001,320006001],
     ...(runtime?{combatWarCry:true,combatWindAssist:true,combatWindBlessing:true}:{})}}));
   let calculator,buffs;
   Object.defineProperty(window,'PandoraOSCalculator',{configurable:true,get:()=>calculator,set:value=>{
    calculator={...value,base:options=>{
     const result=value.base(options);window.__source1106Model=result;
     window.__source1106BaseClasses=Boolean(options.combatContext?.allyClasses?.CLERIC);
     if(runtime&&result?.combat){
      const baseline=value.base({...options,attributeBuffs:{...options.attributeBuffs,
       combatWarCry:false,combatWindAssist:false,combatWindBlessing:false}});
      if(baseline?.combat)window.__sourceRuntimeDeltas1107=['attack','dodge','movementSpeed']
       .map(metric=>result.combat[metric].known-baseline.combat[metric].known);
     }
     return result;
    },alliedNaturalRecoveryPreview:options=>{
     window.__source1106BookNaturalClasses=Boolean(options.classCatalog?.CLERIC);
     return value.alliedNaturalRecoveryPreview(options);
    },alliedInspirationPreview:options=>{
     window.__source1106BookInspirationClasses=Boolean(options.classCatalog?.CLERIC);
     return value.alliedInspirationPreview(options);
    },alliedRecipientPreviews:options=>{
     window.__sourceRuntimeBookClasses1107=Boolean(options.classCatalog?.CLERIC);
     return value.alliedRecipientPreviews(options);
    },activeCombatSkills:options=>{
     window.__sourceRuntimeCombatClasses1107=Boolean(options.classCatalog?.DRAGOON);
     return value.activeCombatSkills(options);
    },supportSkillAvailability:options=>{
     window.__sourceRuntimeSupportClasses1107=Boolean(options.classCatalog?.ASCETIC);
     return value.supportSkillAvailability(options);
    }};
   }});
   Object.defineProperty(window,'PandoraRemakedBuffs',{configurable:true,get:()=>buffs,set:value=>{
    buffs={...value,choices:options=>{
     window.__source1106ChoiceClasses=Boolean(options.classCatalog?.CLERIC);
     return value.choices(options);
    }};
   }});
  },{mode,runtime});
  await context.route('**/*',route=>{
   const request=route.request(),url=request.url();
   if(!url.startsWith(base+'/')){
    if(!['GET','HEAD','OPTIONS'].includes(request.method()))writes.push(request.method()+' '+url);
    return route.abort();
   }
   if(new URL(url).pathname==='/data/os/skills.json')
    return route.fulfill({contentType:'application/json',body:JSON.stringify(skills)});
   if(new URL(url).pathname==='/data/os/meta.json')
    return route.fulfill({contentType:'application/json',body:JSON.stringify(meta)});
   return route.continue();
  });
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  const setting=id=>typeof id==='number'?'legacySkill:'+id:id;
  const field=id=>page.locator('#stageBookPanel [data-book-setting="'+setting(id)+'"]');
  const summary=id=>page.locator('#stageBookPanel [data-book-buff-summary="'+setting(id)+'"]');
  const status=id=>page.locator('#stageBookPanel [data-book-ally-unapplied="'+setting(id)+'"]');
  const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  try{
   for(const language of ['ru','en']){
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
    await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
    await page.locator('#locale [data-locale="'+language+'"]').click();
    await page.waitForFunction(language=>document.documentElement.lang===language,language);
    if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
    await page.locator('#stageAttributes [data-book-page="buffs"]').click();
    const group=field(runtime?runtimeKeys[0]:330005001).locator('xpath=ancestor::details[1]');
    if(await group.getAttribute('open')===null)await group.locator(':scope > summary').click();
    assert.deepEqual(await page.evaluate(()=>[window.__source1106BaseClasses,
     window.__source1106ChoiceClasses,window.__source1106BookNaturalClasses,
     window.__source1106BookInspirationClasses]),[true,true,true,true],
     'The real app propagates source class data to choices, Book and C.base');
    if(runtime){
     assert.deepEqual(await page.evaluate(()=>[window.__sourceRuntimeBookClasses1107,
      window.__sourceRuntimeCombatClasses1107,window.__sourceRuntimeSupportClasses1107]),[true,true,true]);
     const valid=mode==='runtime-current',deltas=await page.evaluate(()=>window.__sourceRuntimeDeltas1107);
     assert.deepEqual(deltas,valid?[11,22,40]:[0,0,0],mode+' actual C.base totals');
     assert.equal(await page.locator('#stageBookPanel .stage-buff-overview>strong').textContent(),'3');
     for(const [index,key] of runtimeKeys.entries()){
      assert.equal(await field(key).isChecked(),true,mode+' restored '+key);
      assert.equal(await field(key).isEnabled(),true,mode+' removable '+key);
      assert.equal(await summary(key).isVisible(),valid);
      assert.equal(await status(key).isVisible(),!valid);
      if(valid)assert.ok((await summary(key).innerText()).startsWith('+'+deltas[index]+' '));
      else{
       assert.equal(await summary(key).textContent(),'');
       assert.equal(await status(key).innerText(),language==='en'?'Not applied':'Не применяется');
      }
     }
     for(const [index,key] of runtimeKeys.entries()){
      await field(key).evaluate(node=>{window.__source1106RetainedCheckbox=node});
      await field(key).click();
      if(valid){
       await field(key).check();
       assert.equal((await current()).attributeBuffs[key],true,'A valid external source can be selected again');
       assert.equal((await page.evaluate(()=>window.__sourceRuntimeDeltas1107))[index],deltas[index]);
       await field(key).uncheck();
      }
      const after=await current();
      assert.equal(after.attributeBuffs[key],false);
      assert.equal(after.attributeBuffs.allyNaturalLevel,56,'Runtime removal preserves unrelated raw profile');
      assert.equal(await page.locator('#stageBookPanel .stage-buff-overview>strong').textContent(),String(2-index));
      assert.equal((await page.evaluate(()=>window.__sourceRuntimeDeltas1107))[index],0);
      if(!valid){
       assert.equal(await field(key).isDisabled(),true);
       await page.evaluate(()=>{
        const input=window.__source1106RetainedCheckbox;
        input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));
       });
       assert.deepEqual(await current(),after,'The actual setter rejects an unavailable runtime source');
      }
     }
     continue;
    }
    if(mode==='valid-source-invalid-profile'){
     assert.equal(await field(330005001).isEnabled(),true);
     await field(330005001).check();
     assert.equal((await current()).attributeBuffs.allyNaturalLevel,56,
      'A source-only gate must not silently correct a restored caster profile');
     assert.equal((await current()).attributeBuffs.remakedSkillIds.includes(330005001),true);
     assert.equal(await summary(330005001).isVisible(),false);
     assert.equal(await status(330005001).innerText(),language==='en'?'Not applied':'Не применяется');
     assert.equal(await page.evaluate(()=>window.__source1106Model.allyNaturalRecovery),null);
     await field(330005001).uncheck();
     assert.equal((await current()).attributeBuffs.allyNaturalLevel,56);
     continue;
    }
    assert.equal(await page.locator('#stageBookPanel .stage-buff-overview>strong').textContent(),'2');
    for(const id of [330005001,320006001]){
     assert.equal(await field(id).isChecked(),true,mode+' restored selected '+id);
     assert.equal(await field(id).isEnabled(),true,mode+' selection remains removable '+id);
     assert.equal(await summary(id).textContent(),'');
     assert.equal(await summary(id).isVisible(),false);
     assert.equal(await status(id).innerText(),language==='en'?'Not applied':'Не применяется');
    }
    assert.deepEqual(await page.evaluate(()=>[window.__source1106Model.allyNaturalRecovery,
     window.__source1106Model.combat.castTime.known]),[null,100]);
    for(const [index,id] of [330005001,320006001].entries()){
     await field(id).evaluate(node=>{window.__source1106RetainedCheckbox=node});
     await field(id).click();
     const after=await current();
     assert.equal(after.attributeBuffs.remakedSkillIds.includes(id),false);
     assert.equal(after.attributeBuffs.allyNaturalLevel,56,'Physical removal preserves the raw profile');
     assert.equal(await page.locator('#stageBookPanel .stage-buff-overview>strong').textContent(),String(1-index));
     if(mode==='unavailable')assert.equal(await field(id).isDisabled(),true,
      'Unavailable sources cannot be selected again');
     else assert.equal(await field(id).count(),0,'Removed missing-source choice leaves the Book');
     // Bypass the disabled DOM control deliberately to reach the real app's
     // onBuff closure. Its source guard must still reject a new selection.
     await page.evaluate(()=>{
      const input=window.__source1106RetainedCheckbox;
      input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));
     });
     assert.deepEqual(await current(),after,'The actual setter rejects unavailable-source re-enabling');
     assert.deepEqual(await page.evaluate(()=>[window.__source1106Model.allyNaturalRecovery,
      window.__source1106Model.combat.castTime.known]),[null,100]);
    }
   }
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  }finally{await context.close()}
 }
 console.log('Chromium ally source app1106/1107: class propagation, five retained external effects, actual setter guards and C.base totals, physical removal, missing records and raw profiles in RU/EN');
}

// Normal startup validates the complete fixture first. Identity/prototype
// mutations then affect the same in-memory catalog supplied to real handlers;
// the startup gate itself must continue rejecting malformed JSON snapshots.
async function runPeaceSourceApp1108(browser,base){
 const original=JSON.parse(readFileSync(new URL('../data/os/skills.json',import.meta.url),'utf8')),
  originalMeta=JSON.parse(readFileSync(new URL('../data/os/meta.json',import.meta.url),'utf8'));
 const modes=['current','invalid-profile','wrong-id','missing-id','inherited-record',
  'low-cap','missing-caps','missing-root','broken-chain'];
 for(const mode of modes){
  const skills=structuredClone(original),meta=structuredClone(originalMeta);
  if(mode==='missing-root'){delete skills[340003001];meta.counts.skills=Object.keys(skills).length}
  const context=await browser.newContext({viewport:{width:1366,height:900}}),errors=[],writes=[];
  await context.addInitScript(mode=>{
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:4,gender:0,job:0,level:45,
    name:'Peace source fixture',attributeBuffs:{priestEnabled:false,allyNaturalLevel:56,
     allyPeaceSpi:mode==='invalid-profile'?'134':134,
     allyPeaceHymn:mode==='invalid-profile'?46:30,
     remakedSkillIds:[320006001,330005001,340003001]}}));
   let calculator;
   const mutatedClasses=new WeakSet(),mutatedSkills=new WeakSet();
   const mutate=(skills,classes)=>{
    if(!skills||!classes)return;
    // Locale changes rebuild catalog objects. Apply this isolated source
    // mutation to each new snapshot, rather than accidentally restoring a
    // valid source after the first RU render.
    if(!mutatedClasses.has(classes)&&classes.CLERIC){
     mutatedClasses.add(classes);
     if(mode==='wrong-id')classes.CLERIC.id='WARRIOR';
     if(mode==='missing-id')delete classes.CLERIC.id;
     if(mode==='inherited-record'){
      const cleric=classes.CLERIC;delete classes.CLERIC;Object.setPrototypeOf(classes,{CLERIC:cleric});
     }
     if(mode==='low-cap')classes.CLERIC.branchCaps.benevolence=60;
     if(mode==='missing-caps')delete classes.CLERIC.branchCaps;
    }
    if(!mutatedSkills.has(skills)&&skills[340003002]?.funcs?.[0]?.fv1){
     mutatedSkills.add(skills);
     if(mode==='broken-chain')skills[340003002].funcs[0].fv1[3]=340004003;
    }
   };
   window.__peaceAppCalls1108=0;
   Object.defineProperty(window,'PandoraOSCalculator',{configurable:true,get:()=>calculator,set:value=>{
    calculator={...value,base:options=>{
     window.__peaceAppCalls1108++;
     const full=value.base(options),without=value.base({...options,attributeBuffs:{...options.attributeBuffs,
      remakedSkillIds:(options.attributeBuffs?.remakedSkillIds||[]).filter(id=>id!==340003001)}});
     window.__peaceAppBaseEqual1108=JSON.stringify(full)===JSON.stringify(without);return full;
    },alliedBuffSource:options=>{
     if(options.id===340003001)mutate(options.skillCatalog,options.classCatalog);
     return value.alliedBuffSource(options);
    },alliedPeaceSongPreview:options=>{
     mutate(options.skills,options.classes);
     const result=value.alliedPeaceSongPreview(options);window.__peaceAppPreview1108=result;return result;
    }};
   }});
  },mode);
  await context.route('**/*',route=>{
   const request=route.request(),url=request.url();
   if(!url.startsWith(base+'/')){
    if(!['GET','HEAD','OPTIONS'].includes(request.method()))writes.push(request.method()+' '+url);
    return route.abort();
   }
   const fixture={'/data/os/skills.json':skills,'/data/os/meta.json':meta}[new URL(url).pathname];
   return fixture?route.fulfill({contentType:'application/json',body:JSON.stringify(fixture)}):route.continue();
  });
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  const key='legacySkill:340003001',field=name=>page.locator('#stageBookPanel [data-book-setting="'+name+'"]'),
   summary=()=>page.locator('#stageBookPanel [data-book-buff-summary="'+key+'"]'),
   status=()=>page.locator('#stageBookPanel [data-book-ally-unapplied="'+key+'"]'),
   current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  try{
   for(const language of ['ru','en']){
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
    await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
    await page.locator('#locale [data-locale="'+language+'"]').click();
    await page.waitForFunction(language=>document.documentElement.lang===language,language);
    if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
    await page.locator('#stageAttributes [data-book-page="buffs"]').click();
    const group=field(key).locator('xpath=ancestor::details[1]');
    if(await group.getAttribute('open')===null)await group.locator(':scope > summary').click();
    const validSource=['current','invalid-profile'].includes(mode),applied=mode==='current';
    assert.equal(await field(key).isChecked(),true,mode+' retained Peace');
    assert.equal(await field(key).isEnabled(),true,mode+' removable Peace');
    assert.equal(await summary().isVisible(),applied,mode+' '+language+' source preview');
    assert.equal(await status().isVisible(),!applied,mode+' '+language+' source status');
    assert.equal(await page.evaluate(()=>window.__peaceAppBaseEqual1108),true,'Peace never changes aggregate C.base');
    const initial=await current();
    assert.equal(initial.attributeBuffs.allyNaturalLevel,56);
    assert.equal(initial.attributeBuffs.allyPeaceSpi,mode==='invalid-profile'?'134':134);
    assert.equal(initial.attributeBuffs.allyPeaceHymn,mode==='invalid-profile'?46:30);
    if(applied)assert.match(await summary().innerText(),/99/);
    else{
     assert.equal(await summary().textContent(),'');
     assert.equal(await status().innerText(),language==='en'?'Not applied':'Не применяется');
    }
    if(!validSource){
     assert.equal(await field('allyPeaceHymn').isEnabled(),true);
     assert.equal(await field('allyPeaceHymn').getAttribute('max'),'500');
     await field('allyPeaceHymn').evaluate(node=>{window.__peaceAppField1108=node});
     await field('allyPeaceHymn').fill('450');await field('allyPeaceHymn').press('Tab');
     assert.equal(await field('allyPeaceHymn').evaluate(node=>node===window.__peaceAppField1108),true);
     assert.equal((await current()).attributeBuffs.allyPeaceHymn,450,
      'Unavailable source cannot clamp through an unverified class cap');
     assert.equal(await summary().isVisible(),false);
    }
    await field(key).evaluate(node=>{window.__peaceAppRetained1108=node});
    await field(key).click();
    const removed=await current();
    assert.deepEqual(removed.attributeBuffs.remakedSkillIds,[320006001,330005001]);
    assert.equal(removed.attributeBuffs.allyNaturalLevel,56);
    assert.equal(removed.attributeBuffs.allyPeaceHymn,validSource?initial.attributeBuffs.allyPeaceHymn:450);
    assert.equal(removed.attributeBuffs.allyPeaceSpi,initial.attributeBuffs.allyPeaceSpi);
    if(validSource){
     await field(key).check();
     const enabled=await current();
     assert.equal(enabled.attributeBuffs.remakedSkillIds.includes(340003001),true);
     assert.equal(enabled.attributeBuffs.allyPeaceSpi,134);
     assert.equal(enabled.attributeBuffs.allyPeaceHymn,mode==='invalid-profile'?45:30);
     assert.match(await summary().innerText(),mode==='invalid-profile'?/103/:/99/);
    }else{
     if(mode==='missing-root')assert.equal(await field(key).count(),0);
     else assert.equal(await field(key).isDisabled(),true);
     const calls=await page.evaluate(()=>window.__peaceAppCalls1108);
     await page.evaluate(()=>{
      const input=window.__peaceAppRetained1108;
      input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));
     });
     assert.deepEqual(await current(),removed,'Actual handler rejects unavailable source before persistence');
     assert.equal(await page.evaluate(()=>window.__peaceAppCalls1108),calls,'Rejected enable does not recalculate');
    }
    assert.equal(await page.evaluate(()=>window.__peaceAppBaseEqual1108),true);
   }
   assert.deepEqual(errors,[],mode+' source scenario');assert.deepEqual(writes,[]);
  }finally{await context.close()}
 }
 console.log('Chromium Peace app1108: 9 modes × RU/EN, normal startup and source drift, real enable/removal guards, unclamped unavailable-source editing, raw preservation and unchanged C.base');
}

async function runFreeWindSourceApp1109(browser,base){
 const read=name=>JSON.parse(readFileSync(new URL('../data/os/'+name+'.json',import.meta.url),'utf8')),
  originalSkills=read('skills'),originalClasses=read('classes'),originalMeta=read('meta');
 const modes=[['current',200],['zero',0],['revised',201],['maximum',1000],
  ['low-cap',null],['unsupported-level',null],['missing-root',null],
  ['wrong-id',null],['inherited-record',null]];
 for(const [mode,expected] of modes){
  const skills=structuredClone(originalSkills),classes=structuredClone(originalClasses),meta=structuredClone(originalMeta);
  if(['zero','revised','maximum'].includes(mode))skills[260010001].funcs[0].fv1[3]=expected;
  if(mode==='low-cap')classes.SNIPER.branchCaps.warding=65;
  if(mode==='unsupported-level')skills[260010001].charLevel=56;
  if(mode==='missing-root'){delete skills[260010001];meta.counts.skills=Object.keys(skills).length}
  const context=await browser.newContext({viewport:{width:1366,height:900}}),errors=[],writes=[];
  await context.addInitScript(mode=>{
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:4,gender:0,job:0,level:45,
    name:'Free Wind source fixture',attributeBuffs:{priestEnabled:false,allyNaturalLevel:56,
     allyPeaceSpi:134,allyPeaceHymn:46,remakedSkillIds:[320006001,330005001,340003001],
     combatWarCry:true,combatWindAssist:true,combatWindBlessing:true,combatFreeWind:true}}));
   let calculator;const mutatedClasses=new WeakSet();
   const mutate=classes=>{
    if(!classes?.SNIPER||mutatedClasses.has(classes))return;
    mutatedClasses.add(classes);
    if(mode==='wrong-id')classes.SNIPER.id='WARRIOR';
    if(mode==='inherited-record'){
     const sniper=classes.SNIPER;delete classes.SNIPER;Object.setPrototypeOf(classes,{SNIPER:sniper});
    }
   };
   window.__freeWindAppCalls1109=0;
   Object.defineProperty(window,'PandoraOSCalculator',{configurable:true,get:()=>calculator,set:value=>{
    calculator={...value,base:options=>{
     mutate(options.combatContext?.allyClasses);window.__freeWindAppCalls1109++;
     const full=value.base(options),solo=value.base({...options,
      attributeBuffs:{...options.attributeBuffs,combatWindBlessing:false}});
     window.__freeWindAppModel1109=full?.combat?.movementSpeed;
     window.__freeWindAppSolo1109=solo?.combat?.movementSpeed?.known;return full;
    },alliedFreeWindPreview:options=>{
     mutate(options.classCatalog);return value.alliedFreeWindPreview(options);
    }};
   }});
  },mode);
  await context.route('**/*',route=>{
   const request=route.request(),url=request.url();
   if(!url.startsWith(base+'/')){
    if(!['GET','HEAD','OPTIONS'].includes(request.method()))writes.push(request.method()+' '+url);
    return route.abort();
   }
   const fixture={'/data/os/skills.json':skills,'/data/os/classes.json':classes,
    '/data/os/meta.json':meta}[new URL(url).pathname];
   return fixture?route.fulfill({contentType:'application/json',body:JSON.stringify(fixture)}):route.continue();
  });
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.stack||error.message));
  const field=()=>page.locator('#stageBookPanel [data-book-setting="combatFreeWind"]'),
   summary=()=>page.locator('#stageBookPanel [data-book-buff-summary="combatFreeWind"]'),
   status=()=>page.locator('#stageBookPanel [data-book-ally-unapplied="combatFreeWind"]'),
   current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
  try{
   for(const language of ['ru','en']){
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
    await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
    await page.locator('#locale [data-locale="'+language+'"]').click();
    await page.waitForFunction(language=>document.documentElement.lang===language,language);
    if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
    await page.locator('#stageAttributes [data-book-page="buffs"]').click();
    const group=field().locator('xpath=ancestor::details[1]');
    if(await group.getAttribute('open')===null)await group.locator(':scope > summary').click();
    const valid=expected!==null,bonus=expected??0,initial=(await current()).attributeBuffs;
    assert.equal(await field().isChecked(),true,mode+' restored Free Wind');
    assert.equal(await field().isEnabled(),true,mode+' removable Free Wind');
    assert.equal(await summary().isVisible(),valid,mode+' '+language+' source amount');
    assert.equal(await status().isVisible(),!valid);
    const model=await page.evaluate(()=>window.__freeWindAppModel1109);
    assert.equal(model.freeWind,bonus);assert.equal(model.active,40);
    assert.equal(model.unknownStacking,bonus>0);assert.equal(model.known,bonus>0?null:140);
    assert.equal(await page.evaluate(()=>window.__freeWindAppSolo1109),100+bonus);
    assert.deepEqual([initial.allyNaturalLevel,initial.allyPeaceSpi,initial.allyPeaceHymn],[56,134,46]);
    if(valid)assert.match(await summary().innerText(),new RegExp('\\+'+bonus+'(?: |$)'));
    else{
     assert.equal(await summary().textContent(),'');
     assert.equal(await status().innerText(),language==='en'?'Not applied':'Не применяется');
    }
    await field().evaluate(node=>{window.__freeWindAppRetained1109=node});
    await field().click();
    const removed=await current();
    assert.equal(removed.attributeBuffs.combatFreeWind,false);
    for(const key of ['remakedSkillIds','combatWarCry','combatWindAssist','combatWindBlessing',
     'allyNaturalLevel','allyPeaceSpi','allyPeaceHymn'])
     assert.deepEqual(removed.attributeBuffs[key],initial[key],mode+' preserves '+key);
    assert.equal((await page.evaluate(()=>window.__freeWindAppModel1109)).freeWind,0);
    if(valid){
     await field().check();
     assert.equal((await current()).attributeBuffs.combatFreeWind,true);
     assert.equal((await page.evaluate(()=>window.__freeWindAppModel1109)).freeWind,expected);
    }else{
     assert.equal(await field().isDisabled(),true);
     const calls=await page.evaluate(()=>window.__freeWindAppCalls1109);
     await page.evaluate(()=>{
      const input=window.__freeWindAppRetained1109;
      input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));
     });
     assert.deepEqual(await current(),removed,'Actual handler rejects unavailable Free Wind before persistence');
     assert.equal(await page.evaluate(()=>window.__freeWindAppCalls1109),calls,'Rejected enable does not recalculate');
    }
   }
   assert.deepEqual(errors,[],mode+' source scenario');assert.deepEqual(writes,[]);
  }finally{await context.close()}
 }
 console.log('Chromium Free Wind app1109: 9 modes × RU/EN, dynamic source values 0/201/1000, real removal/re-enable guards, raw profiles, six neighbors and unknown stacking');
}

// Current official sources; incoming profiles travel through the real saved
// library and shared-link dialog. No remote writes or source substitutions.
async function runRestoredAllyProfiles1105(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const user={username:'ally_profile_1105',token:'a'.repeat(43)};
 const valid={race:4,gender:0,job:0,level:45,stats:{},name:'Ally profile',
  attributeBuffs:{priestEnabled:false,allyNaturalLevel:45,allyPeaceSpi:134,
   allyPeaceHymn:30,remakedSkillIds:[330005001,340003001]}};
 const cases=[
  {name:'Natural level56',key:'allyNaturalLevel',bad:56,good:55},
  {name:'Natural string45',key:'allyNaturalLevel',bad:'45',good:45},
  {name:'Peace Hymn46',key:'allyPeaceHymn',bad:46,good:45},
  {name:'Peace SPR null',key:'allyPeaceSpi',bad:null,good:134},
  {name:'Natural null',key:'allyNaturalLevel',bad:null,good:45},
  {name:'Peace Hymn29',key:'allyPeaceHymn',bad:29,good:30},
  {name:'Peace Hymn array',key:'allyPeaceHymn',bad:[30],good:30}
 ];
 const data=entry=>({...valid,name:entry.name,
  attributeBuffs:{...valid.attributeBuffs,[entry.key]:entry.bad}});
 const records=cases.map((entry,i)=>({id:i.toString(16).padStart(32,'b'),
  name:entry.name,at:1105+i,data:data(entry)}));
 const shares=new Map(cases.map((entry,i)=>['A1105test0'+i,data(entry)]));
 shares.set('A1105empty0',{...valid,attributeBuffs:{priestEnabled:false,
  remakedSkillIds:[330005001,340003001]}});
 const beforeRecords=JSON.stringify(records),writes=[],errors=[];
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.addInitScript(({user})=>{
  localStorage.setItem('ps-account-session.v1',JSON.stringify({...user,expires:Number.MAX_SAFE_INTEGER}));
  if(!localStorage.getItem('ally-profile-1105-seeded')){
   localStorage.setItem('ally-profile-1105-seeded','1');
   localStorage.setItem('ps-build-owner-scope.v1','account:'+user.username);
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:0,job:0,level:45,
    name:'Unsaved receiver',attributeBuffs:{priestEnabled:false}}));
   localStorage.setItem('ps-build-library.v1','[]');
  }
  let calculator;
  Object.defineProperty(window,'PandoraOSCalculator',{configurable:true,get:()=>calculator,set:value=>{
   calculator={...value,base:(...args)=>{
    const result=value.base(...args);if(result)window.__ally1105Model=result.allyNaturalRecovery;
    return result;
   },alliedPeaceSongPreview:(...args)=>{
    const result=value.alliedPeaceSongPreview(...args);window.__ally1105Peace=result;
    return result;
   }};
  }});
 },{user});
 await context.route('**/*',async route=>{
  const request=route.request(),url=request.url(),method=request.method();
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const path=new URL(url).pathname,headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'authorization,content-type',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  const reply=(value,status=200)=>route.fulfill({status,headers,
   contentType:'application/json',body:JSON.stringify(value)});
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  assert.equal(request.headers().authorization,'Bearer '+user.token);
  if(method!=='GET'){writes.push({path,method});return reply({error:'Unexpected write'},403)}
  if(path==='/api/account/me')return reply({account:{username:user.username}});
  if(path==='/api/overrides')return reply({values:{}});
  if(path==='/api/library')return reply({records:records.map(entry=>({id:entry.id,entry}))});
  if(path.startsWith('/api/shared/')){
   const entry=shares.get(path.split('/').pop());
   return entry?reply({share:{schema:1,type:'build',data:entry}}):reply({error:'Unknown share'},404);
  }
  return reply({error:'Unexpected fixture request'},403);
 });
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
 const field=key=>page.locator('#stageBookPanel [data-book-setting="'+key+'"]');
 const summary=id=>page.locator('#stageBookPanel [data-book-buff-summary="legacySkill:'+id+'"]');
 const unapplied=id=>page.locator('#stageBookPanel [data-book-ally-unapplied="legacySkill:'+id+'"]');
 const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
 const ready=async()=>{
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
 };
 const close=async()=>{
  if(await page.locator('#stageAttributes').isVisible())await page.locator('.stage-book-close').click();
 };
 const book=async()=>{
  if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
  await page.locator('#stageAttributes [data-book-page="buffs"]').click();
  const group=field('allyNaturalLevel').locator('xpath=ancestor::details[1]');
  if(await group.getAttribute('open')===null)await group.locator(':scope > summary').click();
 };
 const openSaved=async(index,english)=>{
  await close();await page.locator('#snapshot').click();
  const card=page.locator('.build-card').filter({has:page.locator('.build-card-title',{
   hasText:cases[index].name})});
  await card.getByRole('button',{name:english?'Open':'Открыть',exact:true}).click();
  const discard=card.locator('[data-owner-copy-key="libraryOpenWithoutSave"]');
  if(await discard.isVisible())await discard.click();
  await book();
 };
 const openShared=async(id,english)=>{
  await close();const before=JSON.stringify(await current());
  await page.evaluate(id=>{location.hash='#b/'+id},id);
  const dialog=page.getByRole('dialog',{name:english?'Open build from link?':'Открыть билд по ссылке?'});
  await dialog.waitFor({state:'visible'});
  assert.equal(JSON.stringify(await current()),before,'Preview cannot change the active draft');
  await dialog.getByRole('button',{name:english?'Open without saving':'Открыть без сохранения',exact:true}).click();
  await book();
 };
 const inspectInvalid=async(entry,raw,english)=>{
  const {key}=entry,id=key==='allyNaturalLevel'?330005001:340003001;
  assert.deepEqual((await current()).attributeBuffs[key],raw,'Restored raw remains unchanged');
  assert.equal(await field(key).inputValue(),Number.isFinite(raw)?String(raw):'');
  assert.equal(await field(key).getAttribute('aria-invalid'),'true');
  assert.equal(await field(key).evaluate(node=>node.validity.valid),false);
  const range=page.locator('[data-book-profile-range="'+key+'"]');
  assert.equal(await range.isVisible(),true);
  assert.match(await range.innerText(),english?/Allowed value:/:/Допустимое значение:/);
  assert.equal(await range.locator('[data-guide-key]').getAttribute('data-guide-key'),'buffs.allyProfileRange');
  assert.equal(await field('legacySkill:'+id).isChecked(),true);
  assert.equal(await field('legacySkill:'+id).isDisabled(),false,'Invalid selection remains removable');
  assert.equal(await summary(id).textContent(),'');assert.equal(await summary(id).isVisible(),false);
  assert.equal(await unapplied(id).innerText(),english?'Not applied':'Не применяется');
  assert.equal(await unapplied(id).getAttribute('data-guide-key'),'buffs.reason.allyProfileUnavailable');
  assert.equal(await page.evaluate(id=>id===330005001?window.__ally1105Model:
   window.__ally1105Peace,id),null,'No modeled effect from the rejected profile');
  if(id===330005001){
   await page.locator('#stageAttributes [data-book-page="defense"]').click();
   assert.equal(await page.locator('[data-chapter-stat="mpNaturalAlly"]').count(),0);
   await book();
  }
  await field(key).fill('');await field(key).press('Tab');
  assert.deepEqual((await current()).attributeBuffs[key],raw,'Empty text cannot silently repair a profile');
  assert.equal(await field(key).inputValue(),Number.isFinite(raw)?String(raw):'');
 };
 const correct=async(entry)=>{
  const {key,good}=entry,id=key==='allyNaturalLevel'?330005001:340003001;
  await field(key).evaluate(node=>{window.__ally1105Input=node});
  await field(key).fill(String(good));
  await field(key).press(key==='allyPeaceHymn'?'Shift+Tab':'Tab');
  assert.equal((await current()).attributeBuffs[key],good);
  assert.equal(await field(key).evaluate(node=>node===window.__ally1105Input),true);
  assert.equal(await field(key).getAttribute('aria-invalid'),null);
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.bookSetting),
   key==='allyNaturalLevel'?'legacySkill:340003001':key==='allyPeaceSpi'?'allyPeaceHymn':'allyPeaceSpi');
  assert.equal(await unapplied(id).isVisible(),false);
  assert.equal(await summary(id).isVisible(),true);
  assert.equal(await summary(id).getAttribute('data-guide-key'),null);
  const attrs=(await current()).attributeBuffs;
  if(id===330005001){
   assert.equal(await page.evaluate(()=>window.__ally1105Model?.mpPerPulse),Math.floor(good/10));
   assert.match(await summary(id).innerText(),new RegExp('\\+'+Math.floor(good/10)));
  }else assert.equal(await page.evaluate(()=>window.__ally1105Peace?.value),
   10+Math.floor(attrs.allyPeaceSpi*.6)+Math.floor(attrs.allyPeaceHymn*.3));
 };
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});await ready();
  for(const english of [false,true]){
   if(english){await page.locator('#locale [data-locale="en"]').click();await ready();
    await page.waitForFunction(()=>document.documentElement.lang==='en')}
   for(const index of [0,1,2,3]){
    await openSaved(index,english);await inspectInvalid(cases[index],cases[index].bad,english);
    if(index===0){await page.reload({waitUntil:'domcontentloaded'});await ready();await book();
     await inspectInvalid(cases[index],cases[index].bad,english)}
    await correct(cases[index]);
   }
   for(const index of [0,4,5,6]){
    await openShared('A1105test0'+index,english);
    const raw=Number.isFinite(cases[index].bad)?cases[index].bad:null;
    await inspectInvalid(cases[index],raw,english);await correct(cases[index]);
   }
   await openShared('A1105empty0',english);
   for(const [key,value] of [['allyNaturalLevel',45],['allyPeaceSpi',134],['allyPeaceHymn',30]]){
    assert.equal(await field(key).inputValue(),String(value));
    assert.equal(await field(key).getAttribute('aria-invalid'),null);
   }
   assert.equal(await page.evaluate(()=>window.__ally1105Model?.mpPerPulse),4);
   assert.equal(await page.evaluate(()=>window.__ally1105Peace?.value),99);
  }
  await openSaved(0,true);await field('legacySkill:330005001').uncheck();
  assert.equal((await current()).attributeBuffs.allyNaturalLevel,56);
  assert.equal((await current()).attributeBuffs.remakedSkillIds.includes(330005001),false);
  assert.equal(await field('allyNaturalLevel').count(),0);
  assert.equal(JSON.stringify(records),beforeRecords);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('Chromium ally profiles1105: saved/shared invalid raw, missing defaults, strict effects, explicit correction, native RU/EN Tab, reload and removable selection');
 }finally{await context.close()}
}

// Reproduce a reachable old cloud/shared snapshot through the real app. An
// invalid saved rank stays visible until the user deliberately corrects it.
// Turning off one restored priest selection must not repair its raw profile
// or silently activate the remaining selections. New selections retain the
// existing explicit mastery-normalization behavior.
async function runPriestRemoval1110(browser,base){
 const priestKeys=['priestEncouragement','priestGratia','priestLapisMedio',
  'legacySkill:320003001','legacySkill:320011001','legacySkill:330051001',
  'legacySkill:340001001','legacySkill:340004001'];
 const seed={honorTitle:null,priestEnabled:true,priestClass:'ENCHANTER',priestSpi:134,
  priestBlessing:500,priestHymn:66,priestEncouragement:true,
  priestGratia:true,priestLapisMedio:true,
  combatWarCry:true,combatWindAssist:true,combatWindBlessing:true,combatFreeWind:true,
  allyNaturalLevel:56,allyPeaceSpi:'134',allyPeaceHymn:46,
  remakedSkillIds:[320003001,320006001,320011001,330005001,330051001,
   340001001,340003001,340004001]};
 for(const language of ['ru','en'])for(const key of priestKeys){
  const context=await browser.newContext({viewport:{width:1366,height:900}}),errors=[];
  await context.addInitScript(seed=>{
   if(!localStorage.getItem('priest-removal-1110-seeded')){
    localStorage.setItem('priest-removal-1110-seeded','1');
    localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:4,gender:0,job:0,
     level:45,name:'Priest removal regression',attributeBuffs:seed}));
   }
   let calculator;
   Object.defineProperty(window,'PandoraOSCalculator',{configurable:true,
    get:()=>calculator,set:value=>{
     calculator={...value,base:options=>{
      const result=value.base(options);
      if(result)window.__priestRemoval1110={stats:result.stats,hp:result.hp,mp:result.mp,
       attack:result.combat.attack.known,priestApplied:result.priestApplied,
       priestAvailability:result.priestAvailability};
      return result;
     }};
    }});
  },seed);
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?
   route.continue():route.abort());
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  const field=name=>page.locator('#stageBookPanel [data-book-setting="'+name+'"]');
  const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')).attributeBuffs);
  const result=()=>page.evaluate(()=>window.__priestRemoval1110);
  const ready=async()=>{
   await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
   await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
   if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
   await page.locator('#stageAttributes [data-book-page="buffs"]').click();
   const section=field('priestSpi').locator('xpath=ancestor::details[1]');
   if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
  };
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});await ready();
   await page.locator('#locale [data-locale="'+language+'"]').click();
   await page.waitForFunction(language=>document.documentElement.lang===language,language);await ready();
   const before=await current(),beforeResult=await result();
   assert.equal(before.priestBlessing,500);assert.equal(before.priestHymn,66);
   assert.equal(beforeResult.priestAvailability.valid,false);
   assert.equal(await field(key).isChecked(),true);assert.equal(await field(key).isDisabled(),false);
   await field(key).scrollIntoViewIfNeeded();
   const box=await field(key).boundingBox();assert.ok(box);
   assert.equal(await field(key).evaluate(node=>{
    const r=node.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===node;
   }),true);
   await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
   const expected={...before,remakedSkillIds:[...before.remakedSkillIds]};
   if(key.startsWith('legacySkill:'))expected.remakedSkillIds=expected.remakedSkillIds
    .filter(id=>id!==Number(key.slice('legacySkill:'.length)));
   else expected[key]=false;
   assert.deepEqual(await current(),expected,
    language+' '+key+': removal changes only the requested selection, preserving every raw profile');
   assert.deepEqual(await result(),beforeResult,
    'Removing an unapplied buff cannot activate the other priest effects');
   assert.equal(await field(key).isChecked(),false);
   for(const other of priestKeys.filter(other=>other!==key)){
    assert.equal(await field(other).isChecked(),true);
    assert.equal(await field(other).isDisabled(),false);
    const summary=page.locator('#stageBookPanel [data-book-buff-summary="'+other+'"]'),
     reason=page.locator('#stageBookPanel [data-book-priest-unapplied="'+other+'"]');
    assert.equal(await summary.isVisible(),false);assert.equal(await summary.textContent(),'');
    assert.equal(await reason.innerText(),language==='en'?'Not applied':'Не применяется');
   }
   if(key==='legacySkill:340004001'){
    await page.reload({waitUntil:'domcontentloaded'});await ready();
    assert.deepEqual(await current(),expected,'Reload preserves the unchanged raw profile');
   }
   await field(key).check();
   const enabled=await current();
   assert.equal(enabled.priestBlessing,90);assert.equal(enabled.priestHymn,65);
   assert.equal((await result()).priestAvailability.valid,true,
    'Explicit new selection keeps the existing verified-profile normalization');
   for(const name of ['allyNaturalLevel','allyPeaceSpi','allyPeaceHymn',
    'combatWarCry','combatWindAssist','combatWindBlessing','combatFreeWind'])
    assert.equal(enabled[name],before[name]);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
 console.log('Chromium priest1110 removal: all eight selections preserve raw profiles and unapplied neighbours in RU/EN; explicit new enable retains normalization');
}

// Whole-app source changes use coherent localhost catalogs. Invalid own-class
// metadata is applied only to complete in-memory objects, after the unchanged
// startup schema gate, and separately for every locale-created snapshot.
async function runPriestSourceApp1110(browser,base){
 const original=JSON.parse(readFileSync(new URL('../data/os/skills.json',import.meta.url),'utf8')),
  originalMeta=JSON.parse(readFileSync(new URL('../data/os/meta.json',import.meta.url),'utf8'));
 const entries=[[320012001,'priestEncouragement'],[320007001,'priestGratia'],
  [320008001,'priestLapisMedio'],...[320003001,320011001,330051001,340001001,340004001]
   .map(id=>[id,'legacySkill:'+id])];
 for(const mode of ['source-classes','missing','caster-id','caster-inherited-cap']){
  const skills=structuredClone(original),meta=structuredClone(originalMeta);
  if(mode==='source-classes')for(const [id] of entries)skills[id].classes={};
  if(mode==='missing'){
   for(const [id] of entries)delete skills[id];
   // A missing root also removes its learnable upgrade: the unchanged boot
   // gate must still reject a surviving prerequisite to an absent record.
   for(let changed=true;changed;){
    changed=false;
    for(const [id,skill] of Object.entries(skills))if(skill.prereq>0&&!skills[skill.prereq]){
     delete skills[id];changed=true;
    }
   }
   meta.counts.skills=Object.keys(skills).length;
  }
  for(const language of ['ru','en']){
   const context=await browser.newContext({viewport:{width:1366,height:900}}),errors=[];
   await context.addInitScript(({mode,entries})=>{
    localStorage.setItem('ps-build-studio.v1',JSON.stringify({race:4,gender:0,job:0,level:45,
     name:'Priest source regression',attributeBuffs:{honorTitle:null,priestEnabled:true,
      priestClass:'ENCHANTER',priestSpi:134,priestBlessing:90,priestHymn:65,
      priestEncouragement:true,priestGratia:true,priestLapisMedio:true,
      combatWarCry:true,combatWindAssist:true,combatWindBlessing:true,combatFreeWind:true,
      allyNaturalLevel:56,allyPeaceSpi:'134',allyPeaceHymn:46,
      remakedSkillIds:[...entries.slice(3).map(([id])=>id),320006001,330005001,340003001]
       .sort((a,b)=>a-b)}}));
    const changed=new WeakSet();
    const mutate=classes=>{
     if(!mode.startsWith('caster-')||!classes?.ENCHANTER||changed.has(classes))return;
     changed.add(classes);
     if(mode==='caster-id')classes.ENCHANTER.id='CLERIC';
     else{
      const caps={...classes.ENCHANTER.branchCaps},blessing=caps.blessing;
      delete caps.blessing;Object.setPrototypeOf(caps,{blessing});
      classes.ENCHANTER.branchCaps=caps;
     }
    };
    window.__priestSource1110Calls=0;window.__priestSource1110Writes=0;
    const setItem=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
     if(key==='ps-build-studio.v1')window.__priestSource1110Writes++;
     return setItem.call(this,key,value);
    };
    let calculator;
    Object.defineProperty(window,'PandoraOSCalculator',{configurable:true,
     get:()=>calculator,set:value=>{
      calculator={...value,priestSourceAvailability:options=>{
       mutate(options.classCatalog);return value.priestSourceAvailability(options);
      },base:options=>{
       mutate(options.combatContext?.allyClasses);
       const result=value.base(options);window.__priestSource1110Calls++;
       if(result)window.__priestSource1110Result={stats:result.stats,hp:result.hp,mp:result.mp,
        attack:result.combat.attack.known,priestApplied:result.priestApplied,
        priestAvailability:result.priestAvailability};
       return result;
      }};
     }});
   },{mode,entries});
   await context.route('**/*',route=>{
    const url=route.request().url();if(!url.startsWith(base+'/'))return route.abort();
    if(new URL(url).pathname==='/data/os/skills.json')return route.fulfill({
     contentType:'application/json',body:JSON.stringify(skills)});
    if(new URL(url).pathname==='/data/os/meta.json')return route.fulfill({
     contentType:'application/json',body:JSON.stringify(meta)});
    return route.continue();
   });
   const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
   const field=key=>page.locator('#stageBookPanel [data-book-setting="'+key+'"]');
   const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')).attributeBuffs);
   const result=()=>page.evaluate(()=>window.__priestSource1110Result);
   try{
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
    await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
    await page.locator('#locale [data-locale="'+language+'"]').click();
    await page.waitForFunction(language=>document.documentElement.lang===language,language);
    if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
    await page.locator('#stageAttributes [data-book-page="buffs"]').click();
    const section=field('priestSpi').locator('xpath=ancestor::details[1]');
    if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
    assert.equal((await current()).priestBlessing,90);assert.equal((await current()).priestHymn,65);
    assert.equal(await page.locator('#stageBookPanel .stage-buff-overview>strong').textContent(),'15');
    for(const [id,key] of entries){
     assert.equal(await field(key).isChecked(),true,mode+' '+id+' retained selection');
     assert.equal(await field(key).isDisabled(),false,'A saved unavailable priest choice stays removable');
     const summary=page.locator('#stageBookPanel [data-book-buff-summary="'+key+'"]'),
      reason=page.locator('#stageBookPanel [data-book-priest-unapplied="'+key+'"]');
     assert.equal(await summary.isVisible(),false);assert.equal(await summary.textContent(),'');
     assert.equal(await reason.innerText(),language==='en'?'Not applied':'Не применяется');
     assert.equal((await result()).priestAvailability.skills[id],false);
    }
    if(mode.startsWith('caster-'))for(const [key,next] of [
     ['priestBlessing','priestHymn'],['priestHymn','priestEncouragement']]){
     assert.equal(await field(key).getAttribute('min'),'0');
     assert.equal(await field(key).getAttribute('max'),'500');
     await field(key).evaluate(node=>{window.__priestSource1110Number=node});
     await field(key).fill('450');await field(key).press('Tab');
     assert.equal(await field(key).evaluate(node=>node===window.__priestSource1110Number),true);
     assert.equal(await page.evaluate(()=>document.activeElement?.dataset.bookSetting),next);
     assert.equal((await current())[key],450,'An unverified caster cap cannot clamp an explicit profile edit');
    }
    const before=await current(),beforeResult=await result();
    for(let index=0;index<entries.length;index++){
     const [id,key]=entries[index];
     await field(key).evaluate(node=>{window.__priestSource1110Toggle=node});
     await field(key).scrollIntoViewIfNeeded();const box=await field(key).boundingBox();assert.ok(box);
     assert.equal(await field(key).evaluate(node=>{
      const r=node.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===node;
     }),true);
     await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
     const after=await current();
     if(key.startsWith('legacySkill:'))assert.ok(!after.remakedSkillIds.includes(id));
     else assert.equal(after[key],false);
     assert.equal(await page.locator('#stageBookPanel .stage-buff-overview>strong').textContent(),String(14-index));
     for(const name of ['priestSpi','priestBlessing','priestHymn','allyNaturalLevel','allyPeaceSpi','allyPeaceHymn',
      'combatWarCry','combatWindAssist','combatWindBlessing','combatFreeWind'])assert.equal(after[name],before[name]);
     for(const neighbor of [320006001,330005001,340003001])assert.ok(after.remakedSkillIds.includes(neighbor));
     assert.deepEqual(await result(),beforeResult,'Removing an unavailable source cannot apply a neighbouring effect');
     const rejected=await page.evaluate(()=>{
      const before={state:localStorage.getItem('ps-build-studio.v1'),
       calls:window.__priestSource1110Calls,writes:window.__priestSource1110Writes};
      const input=window.__priestSource1110Toggle;input.checked=true;
      input.dispatchEvent(new Event('change',{bubbles:true}));
      return {before,after:{state:localStorage.getItem('ps-build-studio.v1'),
       calls:window.__priestSource1110Calls,writes:window.__priestSource1110Writes}};
     });
     assert.deepEqual(rejected.after,rejected.before,
      'The real setter rejects a new unavailable source without persist or recalculation');
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 }
 console.log('Chromium priest1110 source: eight saved effects, missing records, invalid caster metadata, explicit profile correction, one-click removal and rejected re-enable in RU/EN');
}

async function runRestoredPriestProfile1102(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const user={username:'priest_profile_1102',token:'p'.repeat(43)};
 const valid={race:4,gender:0,job:0,level:45,stats:{},name:'Restored priest profile',
  attributeBuffs:{priestEnabled:true,priestClass:'ENCHANTER',priestSpi:134,
   priestBlessing:90,priestHymn:30,priestEncouragement:true,
   priestGratia:true,priestLapisMedio:true,remakedSkillIds:[320011001]}};
 const invalid={...valid,attributeBuffs:{...valid.attributeBuffs,priestBlessing:500}};
 const saved={id:'c'.repeat(32),name:valid.name,at:1102,data:invalid};
 const invalidType={...valid,name:'Invalid restored priest SPR',
  attributeBuffs:{...valid.attributeBuffs,priestSpi:null}};
 const savedType={id:'d'.repeat(32),name:invalidType.name,at:1110,data:invalidType};
 const beforeSaved=JSON.stringify(saved),beforeSavedType=JSON.stringify(savedType),writes=[];
 const shares=new Map([
  ['P1102bless1',invalid],
  ['P1102hymn01',{...valid,attributeBuffs:{...valid.attributeBuffs,priestHymn:66}}],
  ['P1110bless1',{...valid,attributeBuffs:{...valid.attributeBuffs,priestBlessing:false}}],
  ['P1110hymn01',{...valid,attributeBuffs:{...valid.attributeBuffs,priestHymn:''}}]
 ]);
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.addInitScript(({user})=>{
  localStorage.setItem('ps-account-session.v1',JSON.stringify({
   ...user,expires:Number.MAX_SAFE_INTEGER}));
  if(!localStorage.getItem('priest-profile-1102-seeded')){
   localStorage.setItem('priest-profile-1102-seeded','1');
   localStorage.setItem('ps-build-owner-scope.v1','account:'+user.username);
   localStorage.setItem('ps-build-studio.v1',JSON.stringify({
    race:0,job:0,level:45,name:'Unsaved receiver',attributeBuffs:{priestEnabled:false}}));
   localStorage.setItem('ps-build-library.v1','[]');
  }
  let calculator;
  Object.defineProperty(window,'PandoraOSCalculator',{configurable:true,
   get:()=>calculator,set:value=>{
    calculator={...value,base:(...args)=>{
     const result=value.base(...args);
     if(result)window.__priest1102Result={stats:result.stats,hp:result.hp,mp:result.mp,
      attack:result.combat.attack.known,gratia:result.priestApplied.gratiaPreview,
      enchantment:result.priestApplied.priestEnchantment,
      encouragement:result.attributeBuffs.trace.find(row=>row.source.includes('Ободрение'))?.amount??0};
     return result;
    }};
   }});
 },{user});
 await context.route('**/*',async route=>{
  const request=route.request(),url=request.url(),method=request.method();
  if(url.startsWith(base+'/'))return route.continue();
  if(!url.startsWith(api+'/'))return route.abort();
  const path=new URL(url).pathname,headers={'access-control-allow-origin':'*',
   'access-control-allow-headers':'authorization,content-type',
   'access-control-allow-methods':'GET,POST,OPTIONS'};
  const reply=(value,status=200)=>route.fulfill({status,headers,
   contentType:'application/json',body:JSON.stringify(value)});
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  assert.equal(request.headers().authorization,'Bearer '+user.token);
  if(method!=='GET'){writes.push({path,method});return reply({error:'Unexpected write'},403)}
  if(path==='/api/account/me')return reply({account:{username:user.username}});
  if(path==='/api/overrides')return reply({values:{}});
  if(path==='/api/library')return reply({records:[
   {id:saved.id,entry:saved},{id:savedType.id,entry:savedType}]});
  if(path.startsWith('/api/shared/')){
   const data=shares.get(path.split('/').pop());
   return data?reply({share:{schema:1,type:'build',data}}):reply({error:'Unknown share'},404);
  }
  return reply({error:'Unexpected fixture request'},403);
 });
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const field=key=>page.locator('#stageBookPanel [data-book-setting="'+key+'"]');
 const hint=key=>page.locator('#stageBookPanel [data-book-profile-range="'+key+'"]');
 const summary=key=>page.locator('#stageBookPanel [data-book-buff-summary="'+key+'"]');
 const unapplied=key=>page.locator('#stageBookPanel [data-book-priest-unapplied="'+key+'"]');
 const chosenPriestKeys=['priestEncouragement','priestGratia','priestLapisMedio','legacySkill:320011001'];
 const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ps-build-studio.v1')));
 const result=()=>page.evaluate(()=>window.__priest1102Result);
 const book=async()=>{
  if(!await page.locator('#stageAttributes').isVisible())await page.locator('#hero').click();
  await page.locator('#stageAttributes [data-book-page="buffs"]').click();
  const section=field('priestSpi').locator('xpath=ancestor::details[1]');
  if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
 };
 const ready=async()=>{
  await page.locator('#startupOverlay').waitFor({state:'hidden',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#originMp')?.textContent!=='—');
 };
 const invalidProfile=async(key,raw,max,english=false)=>{
  assert.equal(await field(key).inputValue(),String(raw),'The Book shows the restored raw rank');
  assert.equal(await field(key).getAttribute('max'),String(max));
  assert.equal(await field(key).getAttribute('aria-invalid'),'true');
  assert.equal(await field(key).evaluate(node=>node.validity.valid),false);
  assert.equal(await hint(key).isVisible(),true);
  assert.match(await hint(key).innerText(),english?/Allowed value/:/Допустимое значение/);
  assert.match(await hint(key).innerText(),new RegExp((key==='priestBlessing'?'61':'0')+'–'+max));
  assert.equal((await current()).attributeBuffs[key],raw,'Rendering cannot rewrite the saved rank');
  for(const chosen of chosenPriestKeys){
   assert.equal(await summary(chosen).isVisible(),false,'An invalid priest cannot advertise an active numeric bonus');
   assert.equal(await summary(chosen).textContent(),'');
   assert.equal(await unapplied(chosen).innerText(),english?'Not applied':'Не применяется');
   assert.equal(await unapplied(chosen).getAttribute('data-guide-key'),'buffs.reason.priestProfileUnavailable');
   assert.equal(await field(chosen).isChecked(),true,'The user selection is retained');
   assert.equal(await field(chosen).isDisabled(),false,'The user can still remove the selected buff');
  }
  assert.equal((await current()).attributeBuffs.priestEncouragement,true);
  const actual=await result();
  assert.deepEqual(actual.stats,{vit:10,str:9,agi:3,dex:5,spi:5,int:2});
  assert.equal(actual.encouragement,0);assert.equal(actual.attack,5);
  assert.equal(actual.hp,934);assert.equal(actual.mp,141);
  assert.equal(actual.gratia,null);assert.equal(actual.enchantment,null);
 };
 const correct=async(key,value)=>{
  await field(key).evaluate(node=>{window.__priest1102Field=node});
  await field(key).fill(String(value));await field(key).press('Tab');
  assert.equal(await field(key).evaluate(node=>node===window.__priest1102Field),true,
   'Explicit correction patches the same mounted field');
  assert.equal(await field(key).getAttribute('aria-invalid'),null);
  assert.equal(await field(key).evaluate(node=>node.validity.valid),true);
  assert.equal(await hint(key).isVisible(),false);
  assert.equal((await current()).attributeBuffs[key],value);
  for(const chosen of chosenPriestKeys){
   assert.equal(await unapplied(chosen).isVisible(),false);
   assert.equal(await summary(chosen).isVisible(),true);
   assert.equal(await summary(chosen).getAttribute('data-guide-key'),null,
    'Calculated values never inherit the owner-editable unavailable caption');
   assert.equal(await field(chosen).isChecked(),true);
  }
  assert.match(await summary('priestEncouragement').innerText(),/(?:СИЛ|STR) \+9/);
  const actual=await result();
  assert.deepEqual(actual.stats,{vit:10,str:18,agi:12,dex:5,spi:5,int:11});
  assert.equal(actual.encouragement,9);assert.equal(actual.attack,10);
  assert.equal(actual.hp,934);assert.equal(actual.mp,141);assert.equal(actual.gratia,22);
  assert.deepEqual(actual.enchantment,{rate:54,flat:20,magicRate:28,verified:false,
   model:'Remaked aura stages with current OS effect coefficients'});
 };
 const invalidRaw=async key=>{
  assert.equal((await current()).attributeBuffs[key],null,
   'An explicit invalid saved/shared value stays invalid instead of receiving a fresh default');
  assert.equal(await field(key).inputValue(),'');
  assert.equal(await field(key).getAttribute('aria-invalid'),'true');
  assert.equal(await field(key).evaluate(node=>node.validity.valid),false);
  assert.equal(await hint(key).isVisible(),true);
  for(const chosen of chosenPriestKeys){
   assert.equal(await field(chosen).isChecked(),true);
   assert.equal(await field(chosen).isDisabled(),false);
   assert.equal(await summary(chosen).isVisible(),false);
   assert.equal(await summary(chosen).textContent(),'');
   assert.equal(await unapplied(chosen).isVisible(),true);
  }
  const actual=await result();
  assert.equal(actual.encouragement,0);assert.equal(actual.attack,5);
  assert.equal(actual.gratia,null);assert.equal(actual.enchantment,null);
 };
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});await ready();
  await page.locator('#snapshot').click();
  const card=page.locator('.build-card').filter({
   has:page.locator('.build-card-title',{hasText:saved.name})});
  await card.getByRole('button',{name:'Открыть',exact:true}).click();
  const discard=card.locator('[data-owner-copy-key="libraryOpenWithoutSave"]');
  if(await discard.isVisible())await discard.click();
  await book();
  console.log('Chromium restored priest1102 observed:',JSON.stringify({
   raw:(await current()).attributeBuffs.priestBlessing,
   field:await field('priestBlessing').inputValue(),result:await result()}));
  await invalidProfile('priestBlessing',500,90);
  await page.reload({waitUntil:'domcontentloaded'});await ready();await book();
  await invalidProfile('priestBlessing',500,90);
  await page.locator('#locale [data-locale="en"]').click();await ready();
  await page.waitForFunction(()=>document.documentElement.lang==='en');await book();
  await invalidProfile('priestBlessing',500,90,true);
  await correct('priestBlessing',90);
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.bookSetting),'priestHymn');
  await page.locator('#locale [data-locale="ru"]').click();await ready();
  await page.waitForFunction(()=>document.documentElement.lang==='ru');
  for(const [share,key,raw,max,corrected] of [
   ['P1102bless1','priestBlessing',500,90,90],
   ['P1102hymn01','priestHymn',66,65,30]
  ]){
   if(await page.locator('#stageAttributes').isVisible())await page.locator('.stage-book-close').click();
   const before=JSON.stringify(await current());
   await page.evaluate(id=>{location.hash='#b/'+id},share);
   const dialog=page.getByRole('dialog',{name:'Открыть билд по ссылке?'});
   await dialog.waitFor({state:'visible'});
   assert.equal(JSON.stringify(await current()),before,'Shared preview leaves the current hero untouched');
   await dialog.getByRole('button',{name:'Открыть без сохранения',exact:true}).click();
   await book();await invalidProfile(key,raw,max);await correct(key,corrected);
  }
  await page.reload({waitUntil:'domcontentloaded'});await ready();await book();
  assert.equal(await field('priestBlessing').inputValue(),'90');
  assert.equal(await field('priestHymn').inputValue(),'30');
  assert.equal(await field('priestBlessing').getAttribute('aria-invalid'),null);
  assert.equal((await result()).encouragement,9,'The corrected profile survives reload without double application');
  if(await page.locator('#stageAttributes').isVisible())await page.locator('.stage-book-close').click();
  await page.locator('#snapshot').click();
  const invalidCard=page.locator('.build-card').filter({
   has:page.locator('.build-card-title',{hasText:savedType.name})});
  await invalidCard.getByRole('button',{name:'Открыть',exact:true}).click();
  const invalidDiscard=invalidCard.locator('[data-owner-copy-key="libraryOpenWithoutSave"]');
  if(await invalidDiscard.isVisible())await invalidDiscard.click();
  await book();await invalidRaw('priestSpi');
  await page.reload({waitUntil:'domcontentloaded'});await ready();await book();
  await invalidRaw('priestSpi');await correct('priestSpi',134);
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.bookSetting),'priestBlessing');
  const beforeBlank=JSON.stringify(await current());
  await field('priestSpi').evaluate(node=>{window.__priest1110BlankField=node});
  await field('priestSpi').fill('');await field('priestSpi').press('Tab');
  assert.equal(JSON.stringify(await current()),beforeBlank,'An empty numeric commit cannot silently become zero');
  assert.equal(await field('priestSpi').inputValue(),'134');
  assert.equal(await field('priestSpi').evaluate(node=>node===window.__priest1110BlankField),true);
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.bookSetting),'priestBlessing');
  for(const [share,key,corrected,next] of [
   ['P1110bless1','priestBlessing',90,'priestHymn'],
   ['P1110hymn01','priestHymn',30,'priestEncouragement']
  ]){
   if(await page.locator('#stageAttributes').isVisible())await page.locator('.stage-book-close').click();
   const before=JSON.stringify(await current());
   await page.evaluate(id=>{location.hash='#b/'+id},share);
   const dialog=page.getByRole('dialog',{name:'Открыть билд по ссылке?'});
   await dialog.waitFor({state:'visible'});
   assert.equal(JSON.stringify(await current()),before);
   await dialog.getByRole('button',{name:'Открыть без сохранения',exact:true}).click();
   await book();await invalidRaw(key);await correct(key,corrected);
   assert.equal(await page.evaluate(()=>document.activeElement?.dataset.bookSetting),next);
  }
  assert.equal(JSON.stringify(saved),beforeSaved,'The stored cloud record is never rewritten');
  assert.equal(JSON.stringify(savedType),beforeSavedType,'Invalid source data is not rewritten in its saved cloud card');
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('Chromium priest1102/1110: saved/shared invalid caps and raw types stay visible, no active bonus, explicit correction, stable native Tab, RU/EN and reload');
 }finally{await context.close()}
}

// The production renderer and calculator run with an isolated pending-editor
// callback. No owner account, network CAS or production data is used here.
async function runPriestOwnerCaption1102(browser){
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const classes=JSON.parse(read('data/os/classes.json')),skills=JSON.parse(read('data/os/skills.json'));
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.route('**/*',route=>route.abort());
 const profiles=[
  {kind:'priest',toggle:'priestEncouragement',field:'priestBlessing',good:90,number:9},
  {kind:'natural',toggle:'legacySkill:330005001',field:'allyNaturalLevel',good:55,number:5},
  {kind:'peace',toggle:'legacySkill:340003001',field:'allyPeaceHymn',good:45,number:103},
  ...[['priestSpi',null,134],['priestBlessing',false,90],['priestHymn','',30]]
   .map(([field,bad,good])=>({kind:'priest',id:320007001,toggle:'priestGratia',field,bad,good,number:22}))
 ];
 const mount=async(profile,mode,source=skills,sourceUnavailable=false)=>{
  const page=await context.newPage();
  await page.setContent('<html lang="'+(mode==='self'?'en':'ru')+'"><body><div id="stageAttributes"></div></body></html>');
  await page.addStyleTag({content:read('pandora-studio-hero-book-additions.css')});
  for(const file of ['pandora-studio-remaked-buffs.js','pandora-os-character-calculator.js',
   'pandora-studio-honor-guide.js','pandora-studio-hero-book.js'])
   await page.addScriptTag({content:read(file)});
  await page.evaluate(({classes,skills,mode,profile,sourceUnavailable})=>{
   const buffs={priestEnabled:true,priestSpi:134,priestBlessing:500,
    priestHymn:30,priestEncouragement:true,allyNaturalLevel:56,
    allyPeaceSpi:134,allyPeaceHymn:46,remakedSkillIds:[330005001,340003001]};
   if(Object.hasOwn(profile,'bad')){
    buffs.priestBlessing=90;buffs.priestHymn=30;
    buffs[profile.field]=profile.bad;buffs[profile.toggle]=true;
   }
   if(mode==='source')buffs.allyNaturalLevel=55;
   const sourceId=profile.id??Number(profile.toggle.slice('legacySkill:'.length)),
    originalSource=sourceUnavailable?structuredClone(skills[sourceId]):null,
    originalCaster=profile.casterUnavailable?structuredClone(classes.ENCHANTER):null;
   if(sourceUnavailable){
    buffs.allyNaturalLevel=45;
    if(profile.kind==='priest'){buffs.priestBlessing=90;buffs.priestHymn=65}
    if(profile.legacyAlias)buffs.resistanceSkillIds=[330004001,410003001];
    else if(profile.id)buffs[profile.toggle]=true;
    else if(!buffs.remakedSkillIds.includes(sourceId))buffs.remakedSkillIds.push(sourceId);
    if(profile.casterUnavailable){
     classes.ENCHANTER.id='CLERIC';buffs.priestBlessing=450;buffs.priestHymn=450;
    }else skills[sourceId].classes={};
   }
   const z={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
   window.__ownerPriestToggles=[];
   const render=(liveRefresh=false)=>{
    const modifiers=window.PandoraOSCalculator.base({classData:classes.WARRIOR,
     raceData:{vit:10,str:9,agi:3,dex:5,spi:5,int:2},jobData:z,allocation:z,level:45,
     attributeBuffs:buffs,combatContext:{jobKey:'WARRIOR',skillCatalog:skills,allyClasses:classes,
      externalPriest:{enabled:true,spi:buffs.priestSpi,blessing:buffs.priestBlessing,
       hymn:buffs.priestHymn,jobKey:'ENCHANTER',classCaps:classes.ENCHANTER.branchCaps}}});
    window.__ownerAllyModel=modifiers.allyNaturalRecovery;
    window.__ownerRawProfile1111=structuredClone(buffs);
    window.__ownerPriestValues1110=modifiers.priestCast;
    window.__ownerPriestState1110={blessing:buffs.priestBlessing,hymn:buffs.priestHymn,
     availability:modifiers.priestAvailability,
     source:window.PandoraOSCalculator.priestSourceAvailability({skillCatalog:skills,classCatalog:classes})};
    const availableOptions={skillCatalog:skills,classCatalog:classes,jobKey:'WARRIOR',level:45,
     branchMasteries:{},selected:{combatWarCry:true,combatWindAssist:true,combatWindBlessing:true}},
     combat=window.PandoraOSCalculator.activeCombatSkills(availableOptions),
     support=window.PandoraOSCalculator.supportSkillAvailability(availableOptions);
    window.__ownerRuntimeAmount1107=profile.kind==='freeWind'?
     window.PandoraOSCalculator.alliedFreeWindPreview({skillCatalog:skills,classCatalog:classes})?.bonus??null:
     window.PandoraOSCalculator.alliedRecipientPreviews({
      skillCatalog:skills,classCatalog:classes,combat:modifiers.combat})?.[profile.kind]?.bonus??null;
    window.PandoraStageAttributes.render(document.querySelector('#stageAttributes'),{
     page:'buffs',buffs,modifiers,liveRefresh,gameTerms:{classes,skills},canEdit:mode!=='guest',
     availability:{combatWarCry:combat.warCry,combatWindAssist:support.windAssist,
      combatWindBlessing:support.windBlessing},
     remakedBuffRows:window.PandoraRemakedBuffs.choices({skills,classCatalog:classes,selected:buffs.remakedSkillIds,
      jobKey:'WARRIOR',level:45,branchMasteries:{},branchCaps:classes.WARRIOR.branchCaps}),
     resistanceSkillChoices:window.PandoraOSCalculator.resistanceSkillChoices(skills),
     onBuff:(key,value)=>{
      if(key===profile.toggle)window.__ownerPriestToggles.push(value);
      if(key.startsWith('legacySkill:')){
       const id=Number(key.slice(12)),selected=new Set(buffs.remakedSkillIds);
       if(value)selected.add(id);else selected.delete(id);
       buffs.remakedSkillIds=[...selected];
       if(id===330004001&&Array.isArray(buffs.resistanceSkillIds))
        buffs.resistanceSkillIds=buffs.resistanceSkillIds.filter(selected=>selected!==id);
      }else buffs[key]=typeof value==='boolean'?value:Number(value);
      render();
     },
     onTextEdit:(node,key)=>{
      const expected=profile.kind==='priest'?'buffs.reason.priestProfileUnavailable':
       'buffs.reason.allyProfileUnavailable';
      if(key!==expected)throw Error('Unexpected edited key '+key);
      const editor=mode==='self'?node:document.createElement('span');
      editor.classList.add('wiki-inline-input');editor.dataset.ownerTextField='true';
      editor.setAttribute('contenteditable','false');editor.textContent='Pending owner caption';
      if(mode==='descendant')node.replaceChildren(editor);
      window.__pendingPriestOwner=editor;window.__pendingPriestReason=node;
     }});
   };
   window.__ownerExternalRefresh=()=>render(true);
   window.__ownerSourceRestore1106=()=>{
    skills[sourceId]=originalSource;
    if(originalCaster)classes.ENCHANTER=originalCaster;
    render(true);
   };
   render();document.querySelectorAll('details').forEach(node=>{node.open=true});
  },{classes,skills:source,mode,profile,sourceUnavailable});
  return page;
 };
 try{
  for(const profile of profiles)for(const [mode,activation] of [
   ['descendant','dblclick'],['self','F2'],['guest','click']]){
   const page=await mount(profile,mode);
   const checkbox=page.locator('[data-book-setting="'+profile.toggle+'"]');
   const reason=page.locator('[data-book-'+(profile.kind==='priest'?'priest':'ally')+
    '-unapplied="'+profile.toggle+'"]');
   if(mode==='guest'){
    await reason.click();
    assert.equal(await checkbox.isChecked(),false,'The guest label still removes the invalid selected buff');
    assert.deepEqual(await page.evaluate(()=>window.__ownerPriestToggles),[false]);
    await page.close();continue;
   }
   await checkbox.click();assert.equal(await checkbox.isChecked(),false);
   await checkbox.click();assert.equal(await checkbox.isChecked(),true);
   if(activation==='dblclick')await reason.dblclick();
   else{
    await reason.focus();
    assert.equal(await reason.evaluate(node=>document.activeElement===node),true);
    await page.keyboard.press('F2');
   }
   assert.equal(await page.evaluate(()=>Boolean(window.__pendingPriestOwner)),true,
    activation+' opens the owner caption without toggling or rerendering it');
   assert.deepEqual(await page.evaluate(()=>window.__ownerPriestToggles),[false,true]);
   assert.equal(await page.evaluate(toggle=>{
    const target=document.querySelector('#stageAttributes');
    const controls=['.stage-attribute-head','.stage-attribute-tabs',
     '[data-book-setting="'+toggle+'"]'].map(selector=>target.querySelector(selector));
    window.__ownerExternalRefresh();
    return controls.every(node=>node.isConnected)&&window.__pendingPriestOwner.isConnected;
   },profile.toggle),true,'External numeric refresh keeps pending caption and native navigation mounted');
   assert.equal(await page.evaluate(()=>window.__pendingPriestOwner.textContent),'Pending owner caption');
   const field=page.locator('[data-book-setting="'+profile.field+'"]');
   await field.fill(String(profile.good));await field.press('Tab');
   assert.equal(await field.getAttribute('aria-invalid'),null);
   assert.equal(await page.evaluate(()=>window.__pendingPriestOwner.isConnected),true);
   assert.equal(await page.evaluate(()=>window.__pendingPriestOwner.textContent),'Pending owner caption');
   assert.equal(await page.evaluate(()=>window.__pendingPriestReason.hidden),false);
   const numeric=page.locator('[data-book-buff-summary="'+profile.toggle+'"]');
   assert.equal(await numeric.getAttribute('data-guide-key'),null);
   assert.match(await numeric.innerText(),new RegExp(String(profile.number)));
   assert.equal(await checkbox.isChecked(),true);
   await page.close();
  }
  // The already-supported FV1 level coefficient must agree in Book and core.
  // This changes only an isolated fixture, never the source catalog files.
  const revised=structuredClone(skills);revised[330005001].funcs[0].fv1[1]=11;
  const page=await mount(profiles[1],'source',revised);
  assert.equal(await page.evaluate(()=>window.__ownerAllyModel?.mpPerPulse),6);
  assert.match(await page.locator('[data-book-buff-summary="legacySkill:330005001"]').innerText(),/ОМ \+6/);
  assert.equal(await page.locator('[data-book-ally-unapplied="legacySkill:330005001"]').isVisible(),false);
  await page.close();
  for(const profile of [profiles[1],profiles[2],{kind:'inspiration',toggle:'legacySkill:320006001',
   field:'allyNaturalLevel',good:55,number:50},
   {kind:'freeWind',id:260010001,toggle:'combatFreeWind',field:'allyNaturalLevel',good:55},
   ...[['combatWarCry',320001001,'warCry'],['combatWindAssist',260006001,'windAssist'],
    ['combatWindBlessing',320004001,'windBlessing']].map(([toggle,id,kind])=>({
     toggle,id,kind,field:'allyNaturalLevel',good:55})),
   ...[[100055001,'massConcentration'],[330004001,'divineBlessing'],[320002001,'blessedRepose']]
    .map(([id,kind])=>({toggle:'legacySkill:'+id,kind,fixedParty:true,field:'allyNaturalLevel',good:55})),
   {toggle:'legacySkill:330004001',kind:'divineBlessing',fixedParty:true,legacyAlias:true,
    field:'allyNaturalLevel',good:55},
   ...[[320012001,'priestEncouragement','encouragement'],[320007001,'priestGratia','gratia'],
    [320008001,'priestLapisMedio','lapisMedio'],[320003001,null,'groupBarrier'],
    [320011001,null,'enchantAuraRate'],[330051001,null,'holyWeapon'],
    [340001001,null,'minstrel'],[340004001,null,'sage']].map(([id,toggle,amountKey])=>({
     ...(toggle?{id}:{}),toggle:toggle||'legacySkill:'+id,kind:'priest',amountKey,
     field:'priestSpi',good:135})),
   {kind:'priest',id:320012001,toggle:'priestEncouragement',field:'priestSpi',good:135,
    casterUnavailable:true}
  ])for(const mode of ['descendant','self']){
   const page=await mount(profile,mode,skills,true),
    checkbox=page.locator('[data-book-setting="'+profile.toggle+'"]'),
    reason=page.locator('[data-book-'+(profile.kind==='priest'?'priest':'ally')+'-unapplied="'+profile.toggle+'"]'),
    field=page.locator('[data-book-setting="'+profile.field+'"]');
   assert.equal(await checkbox.isChecked(),true);
   assert.equal(await checkbox.isEnabled(),true,'An unavailable selected source stays removable');
   assert.equal(await reason.isVisible(),true);
   if(mode==='descendant')await reason.dblclick();
   else{await reason.focus();await page.keyboard.press('F2')}
   await field.evaluate(node=>{window.__ownerSourceNumber1106=node});
   await field.fill(String(profile.good));await field.press('Tab');
   assert.equal(await field.evaluate(node=>node===window.__ownerSourceNumber1106),true);
   assert.equal(await page.evaluate(()=>window.__pendingPriestOwner.isConnected),true);
   assert.equal(await page.evaluate(()=>window.__pendingPriestOwner.textContent),'Pending owner caption');
   assert.equal(await page.locator('[data-book-buff-summary="'+profile.toggle+'"]').isVisible(),false,
    'Correcting a profile must not authorize its unavailable source');
   assert.equal(await page.evaluate(()=>{
    const number=window.__ownerSourceNumber1106,editor=window.__pendingPriestOwner,
     status=window.__pendingPriestReason;
    window.__ownerSourceRestore1106();
    return number.isConnected&&editor.isConnected&&status.isConnected;
   }),true,'Source recovery refresh preserves pending owner caption and native input');
   assert.equal(await page.evaluate(()=>window.__pendingPriestOwner.textContent),'Pending owner caption');
   assert.equal(await page.evaluate(()=>window.__pendingPriestReason.hidden),false,
    'An unfinished owner caption remains accessible until the editor completes');
   const summary=page.locator('[data-book-buff-summary="'+profile.toggle+'"]');
   assert.equal(await summary.getAttribute('data-guide-key'),null);
   if(profile.casterUnavailable){
    const restored=await page.evaluate(()=>window.__ownerPriestState1110);
    assert.equal(restored.source.valid,true);assert.equal(restored.availability.valid,false);
    assert.equal(restored.blessing,450);assert.equal(restored.hymn,450);
    for(const [key,max] of [['priestBlessing',90],['priestHymn',65]]){
     const mastery=page.locator('[data-book-setting="'+key+'"]');
     assert.equal(await mastery.inputValue(),'450');assert.equal(await mastery.getAttribute('max'),String(max));
     assert.equal(await mastery.getAttribute('aria-invalid'),'true');
    }
    assert.equal(await summary.isVisible(),false);assert.equal(await summary.textContent(),'');
   }else{
    const amount=profile.kind==='priest'?
     await page.evaluate(key=>window.__ownerPriestValues1110[key],profile.amountKey):
     profile.id||profile.fixedParty?await page.evaluate(()=>window.__ownerRuntimeAmount1107):profile.number;
    assert.equal(Number.isFinite(amount),true,'Recovered source has a numeric recipient effect');
    assert.match(await summary.innerText(),new RegExp(String(amount)));
   }
   assert.equal(await checkbox.isChecked(),true);
   if(profile.fixedParty){
    const saved=await page.evaluate(()=>window.__ownerRawProfile1111);
    assert.equal(saved.priestBlessing,500);assert.equal(saved.priestHymn,30);
    assert.equal(saved.allyPeaceSpi,134);assert.equal(saved.allyPeaceHymn,46);
    assert.equal(saved.allyNaturalLevel,55);
    if(profile.legacyAlias){
     assert.deepEqual(saved.resistanceSkillIds,[330004001,410003001]);
     assert.equal(saved.remakedSkillIds.includes(330004001),false);
    }else assert.ok(saved.remakedSkillIds.includes(Number(profile.toggle.slice(12))));
   }
   assert.deepEqual(await page.evaluate(()=>window.__ownerPriestToggles),[],
    'Owner editing and numeric/source refresh never toggle the saved external effect');
   await page.close();
  }
  console.log('Chromium profile owner1102/1105: RU/EN F2/double-click, pending captions, stable numeric refresh, removable invalid choices and supported Natural FV parity');
  console.log('Chromium ally source owner1106/1107/1108/1109: seven external effects, invalid source, native numeric commit and recovery keep owner drafts and calculated summaries separate');
  console.log('Chromium priest owner1110: all eight sources recover without replacing pending captions or numeric inputs; invalid raw types remain explicitly correctable');
  console.log('Chromium fixed party owner1111: three sources and legacy Divine alias recover while pending owner captions, native focus and raw neighbour profiles remain intact');
 }finally{await context.close()}
}
