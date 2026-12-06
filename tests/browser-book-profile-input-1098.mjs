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
 await runRestoredPriestProfile1102(browser,base);
 await runPriestOwnerCaption1102(browser);
}

// Reproduce a reachable old cloud/shared snapshot through the real app. An
// invalid saved rank stays visible until the user deliberately corrects it.
async function runRestoredPriestProfile1102(browser,base){
 const api='https://ps-build-studio-cloud.bonaqu.workers.dev';
 const user={username:'priest_profile_1102',token:'p'.repeat(43)};
 const valid={race:4,gender:0,job:0,level:45,stats:{},name:'Restored priest profile',
  attributeBuffs:{priestEnabled:true,priestClass:'ENCHANTER',priestSpi:134,
   priestBlessing:90,priestHymn:30,priestEncouragement:true,
   priestGratia:true,priestLapisMedio:true,remakedSkillIds:[320011001]}};
 const invalid={...valid,attributeBuffs:{...valid.attributeBuffs,priestBlessing:500}};
 const saved={id:'c'.repeat(32),name:valid.name,at:1102,data:invalid};
 const beforeSaved=JSON.stringify(saved),writes=[];
 const shares=new Map([
  ['P1102bless1',invalid],
  ['P1102hymn01',{...valid,attributeBuffs:{...valid.attributeBuffs,priestHymn:66}}]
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
  if(path==='/api/library')return reply({records:[{id:saved.id,entry:saved}]});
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
  assert.equal(JSON.stringify(saved),beforeSaved,'The stored cloud record is never rewritten');
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('Chromium priest1102: saved/shared invalid caps stay visible, no active bonus, explicit correction, stable focus, RU/EN and reload');
 }finally{await context.close()}
}

// The production renderer and calculator run with an isolated pending-editor
// callback. No owner account, network CAS or production data is used here.
async function runPriestOwnerCaption1102(browser){
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const classes=JSON.parse(read('data/os/classes.json')),skills=JSON.parse(read('data/os/skills.json'));
 const context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.route('**/*',route=>route.abort());
 try{
  for(const [mode,activation] of [['descendant','dblclick'],['self','F2'],['guest','click']]){
   const page=await context.newPage();
   await page.setContent('<html lang="ru"><body><div id="stageAttributes"></div></body></html>');
   await page.addStyleTag({content:read('pandora-studio-hero-book-additions.css')});
   for(const file of ['pandora-os-character-calculator.js','pandora-studio-honor-guide.js','pandora-studio-hero-book.js'])
    await page.addScriptTag({content:read(file)});
   await page.evaluate(({classes,skills,mode})=>{
    const buffs={priestEnabled:true,priestSpi:134,priestBlessing:500,
     priestHymn:30,priestEncouragement:true};
    const z={vit:0,str:0,agi:0,dex:0,spi:0,int:0};
    window.__ownerPriestToggles=[];
    const render=(liveRefresh=false)=>{
     const modifiers=window.PandoraOSCalculator.base({classData:classes.WARRIOR,
      raceData:{vit:10,str:9,agi:3,dex:5,spi:5,int:2},jobData:z,allocation:z,level:45,
      attributeBuffs:buffs,combatContext:{jobKey:'WARRIOR',skillCatalog:skills,
       externalPriest:{enabled:true,spi:buffs.priestSpi,blessing:buffs.priestBlessing,
        hymn:buffs.priestHymn,jobKey:'ENCHANTER',classCaps:classes.ENCHANTER.branchCaps}}});
     window.PandoraStageAttributes.render(document.querySelector('#stageAttributes'),{
      page:'buffs',buffs,modifiers,liveRefresh,gameTerms:{classes,skills},canEdit:mode!=='guest',
      onBuff:(key,value)=>{
       if(key==='priestEncouragement')window.__ownerPriestToggles.push(value);
       buffs[key]=typeof value==='boolean'?value:Number(value);render();
      },
      onTextEdit:(node,key)=>{
       if(key!=='buffs.reason.priestProfileUnavailable')throw Error('Unexpected edited key '+key);
       const editor=mode==='self'?node:document.createElement('span');
       editor.classList.add('wiki-inline-input');editor.dataset.ownerTextField='true';
       editor.setAttribute('contenteditable','false');editor.textContent='Pending owner caption';
       if(mode==='descendant')node.replaceChildren(editor);
       window.__pendingPriestOwner=editor;window.__pendingPriestReason=node;
      }});
    };
    window.__ownerExternalRefresh=()=>render(true);
    render();document.querySelectorAll('details').forEach(node=>{node.open=true});
   },{classes,skills,mode});
   const checkbox=page.locator('[data-book-setting="priestEncouragement"]');
   const reason=page.locator('[data-book-priest-unapplied="priestEncouragement"]');
   if(mode==='guest'){
    await reason.click();
    assert.equal(await checkbox.isChecked(),false,'The guest label still toggles the chosen buff');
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
   assert.deepEqual(await page.evaluate(()=>window.__ownerPriestToggles),[false,true],
    'Only explicit owner checkbox clicks change the saved selection');
   assert.equal(await page.evaluate(()=>{
    const target=document.querySelector('#stageAttributes');
    const controls=['.stage-attribute-head','.stage-attribute-tabs',
     '[data-book-setting="priestEncouragement"]'].map(selector=>target.querySelector(selector));
    window.__ownerExternalRefresh();
    return controls.every(node=>node.isConnected)&&window.__pendingPriestOwner.isConnected;
   }),true,'External numeric refresh keeps the pending caption and native navigation mounted');
   assert.equal(await page.evaluate(()=>window.__pendingPriestOwner.textContent),'Pending owner caption');
   const field=page.locator('[data-book-setting="priestBlessing"]');
   await field.fill('90');await field.press('Tab');
   assert.equal(await field.getAttribute('aria-invalid'),null);
   assert.equal(await page.evaluate(()=>window.__pendingPriestOwner.isConnected),true);
   assert.equal(await page.evaluate(()=>window.__pendingPriestOwner.textContent),'Pending owner caption');
   assert.equal(await page.evaluate(()=>window.__pendingPriestReason.hidden),false);
   const numeric=page.locator('[data-book-buff-summary="priestEncouragement"]');
   assert.equal(await numeric.getAttribute('data-guide-key'),null);
   assert.match(await numeric.innerText(),/СИЛ \+9/);
   assert.equal(await checkbox.isChecked(),true);
   await page.close();
  }
  console.log('Chromium priest owner1102: actual double-click/F2, pending self/descendant preserved, guest and owner checkbox clicks unchanged');
 }finally{await context.close()}
}
